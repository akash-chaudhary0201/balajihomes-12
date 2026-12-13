"use client";

import { useMemo, useState, type FormEvent } from "react";
import { FLOORS, type PublicUser } from "@/lib/demo-credentials";
import {
  FAMILY_RELATIONS,
  VEHICLE_TYPES,
  type FamilyRelation,
  type FlatProfile,
  type VehicleType,
} from "@/lib/flat-profile-types";

interface FlatDetailsPanelProps {
  currentUser: PublicUser;
  profiles: FlatProfile[];
  onProfilesChange: (profiles: FlatProfile[]) => void;
}

const VEHICLE_BADGE_STYLES: Record<VehicleType, string> = {
  Car: "border-indigo-200 bg-indigo-50 text-indigo-700",
  "Bike / Scooter": "border-emerald-200 bg-emerald-50 text-emerald-700",
  "EV / Other": "border-sky-200 bg-sky-50 text-sky-700",
};

export function FlatDetailsPanel({
  currentUser,
  profiles,
  onProfilesChange,
}: FlatDetailsPanelProps) {
  const canManageAnyFlat =
    currentUser.role === "super_admin" || currentUser.role === "admin";
  const canViewAllFamilyTrees = canManageAnyFlat;

  const [managedFlat, setManagedFlat] = useState<string>(
    currentUser.flatNumber ?? "101"
  );
  const activeFlatNumber =
    currentUser.role === "resident"
      ? (currentUser.flatNumber ?? "101")
      : managedFlat;

  const activeProfile = useMemo(
    () => profiles.find((p) => p.flatNumber === activeFlatNumber) ?? null,
    [profiles, activeFlatNumber]
  );

  // Family member form state
  const [showFamilyForm, setShowFamilyForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberRelation, setMemberRelation] =
    useState<FamilyRelation>("Spouse");
  const [memberAge, setMemberAge] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [memberOccupation, setMemberOccupation] = useState("");
  const [familyBusy, setFamilyBusy] = useState(false);
  const [familyError, setFamilyError] = useState<string | null>(null);

  // Vehicle form state
  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [vehicleType, setVehicleType] = useState<VehicleType>("Car");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [parkingSlot, setParkingSlot] = useState("");
  const [vehicleBusy, setVehicleBusy] = useState(false);
  const [vehicleError, setVehicleError] = useState<string | null>(null);

  // Building-wide vehicle search/filter (visible to all residents, admin, super_admin)
  const [vehicleSearch, setVehicleSearch] = useState("");
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<
    "all" | VehicleType
  >("all");

  // Building-wide family tree directory filters (admin & super_admin only)
  const [familySearch, setFamilySearch] = useState("");
  const [familyFloorFilter, setFamilyFloorFilter] = useState<"all" | number>(
    "all"
  );
  const [onlyPopulatedTrees, setOnlyPopulatedTrees] = useState(false);

  const allVehicles = useMemo(() => {
    const rows: Array<{
      flatNumber: string;
      floorNumber: number;
      ownerName: string;
      ownerPhone: string;
      vehicle: FlatProfile["vehicles"][number];
    }> = [];
    for (const p of profiles) {
      for (const v of p.vehicles) {
        rows.push({
          flatNumber: p.flatNumber,
          floorNumber: p.floorNumber,
          ownerName: p.ownerName,
          ownerPhone: p.ownerPhone,
          vehicle: v,
        });
      }
    }
    return rows;
  }, [profiles]);

  const filteredAllVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    return allVehicles.filter((row) => {
      if (
        vehicleTypeFilter !== "all" &&
        row.vehicle.vehicleType !== vehicleTypeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.vehicle.vehicleNumber.toLowerCase().includes(q) ||
        row.vehicle.model.toLowerCase().includes(q) ||
        row.vehicle.color.toLowerCase().includes(q) ||
        row.vehicle.parkingSlot.toLowerCase().includes(q) ||
        row.flatNumber.toLowerCase().includes(q) ||
        row.ownerName.toLowerCase().includes(q)
      );
    });
  }, [allVehicles, vehicleSearch, vehicleTypeFilter]);

  const filteredFamilyProfiles = useMemo(() => {
    if (!canViewAllFamilyTrees) return [];
    const q = familySearch.trim().toLowerCase();
    return profiles.filter((p) => {
      if (familyFloorFilter !== "all" && p.floorNumber !== familyFloorFilter) {
        return false;
      }
      if (onlyPopulatedTrees && p.familyMembers.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        p.flatNumber.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        p.familyMembers.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.relation.toLowerCase().includes(q)
        )
      );
    });
  }, [
    canViewAllFamilyTrees,
    profiles,
    familySearch,
    familyFloorFilter,
    onlyPopulatedTrees,
  ]);

  async function handleAddFamilyMember(e: FormEvent) {
    e.preventDefault();
    setFamilyBusy(true);
    setFamilyError(null);
    try {
      const res = await fetch("/api/flat-profiles/family", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flatNumber: activeFlatNumber,
          name: memberName,
          relation: memberRelation,
          age: memberAge,
          phone: memberPhone,
          occupation: memberOccupation,
        }),
      });
      const data = (await res.json()) as {
        profiles?: FlatProfile[];
        error?: string;
      };
      if (!res.ok || !data.profiles) {
        setFamilyError(data.error ?? "Failed to add family member.");
        return;
      }
      onProfilesChange(data.profiles);
      setMemberName("");
      setMemberAge("");
      setMemberPhone("");
      setMemberOccupation("");
      setShowFamilyForm(false);
    } catch {
      setFamilyError("Network error while adding family member.");
    } finally {
      setFamilyBusy(false);
    }
  }

  async function handleRemoveFamilyMember(memberId: string) {
    setFamilyBusy(true);
    setFamilyError(null);
    try {
      const res = await fetch("/api/flat-profiles/family", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flatNumber: activeFlatNumber,
          memberId,
        }),
      });
      const data = (await res.json()) as {
        profiles?: FlatProfile[];
        error?: string;
      };
      if (!res.ok || !data.profiles) {
        setFamilyError(data.error ?? "Failed to remove family member.");
        return;
      }
      onProfilesChange(data.profiles);
    } catch {
      setFamilyError("Network error while removing family member.");
    } finally {
      setFamilyBusy(false);
    }
  }

  async function handleAddVehicle(e: FormEvent) {
    e.preventDefault();
    setVehicleBusy(true);
    setVehicleError(null);
    try {
      const res = await fetch("/api/flat-profiles/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flatNumber: activeFlatNumber,
          vehicleType,
          vehicleNumber,
          model: vehicleModel,
          color: vehicleColor,
          parkingSlot,
        }),
      });
      const data = (await res.json()) as {
        profiles?: FlatProfile[];
        error?: string;
      };
      if (!res.ok || !data.profiles) {
        setVehicleError(data.error ?? "Failed to add vehicle.");
        return;
      }
      onProfilesChange(data.profiles);
      setVehicleNumber("");
      setVehicleModel("");
      setVehicleColor("");
      setParkingSlot("");
      setShowVehicleForm(false);
    } catch {
      setVehicleError("Network error while adding vehicle.");
    } finally {
      setVehicleBusy(false);
    }
  }

  async function handleRemoveVehicle(vehicleId: string) {
    setVehicleBusy(true);
    setVehicleError(null);
    try {
      const res = await fetch("/api/flat-profiles/vehicles", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flatNumber: activeFlatNumber,
          vehicleId,
        }),
      });
      const data = (await res.json()) as {
        profiles?: FlatProfile[];
        error?: string;
      };
      if (!res.ok || !data.profiles) {
        setVehicleError(data.error ?? "Failed to remove vehicle.");
        return;
      }
      onProfilesChange(data.profiles);
    } catch {
      setVehicleError("Network error while removing vehicle.");
    } finally {
      setVehicleBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Editable Flat Workspace (My Flat for Resident, or Flat Selector for Admin/Super Admin) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {currentUser.role === "resident"
                ? `My Flat Profile — Flat ${activeFlatNumber}`
                : `Manage Flat Family Tree & Vehicles — Flat ${activeFlatNumber}`}
            </h2>
            <p className="text-xs text-slate-500">
              {activeProfile
                ? `Primary Owner: ${activeProfile.ownerName} • Floor ${activeProfile.floorNumber}`
                : "Select a flat to view or add family members and vehicles."}
            </p>
          </div>

          {canManageAnyFlat && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="manage-flat-select"
                className="text-xs font-semibold text-slate-600 shrink-0"
              >
                Select Flat:
              </label>
              <select
                id="manage-flat-select"
                value={activeFlatNumber}
                onChange={(e) => setManagedFlat(e.target.value)}
                className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {FLOORS.map((floor) => (
                  <optgroup key={floor.floorNumber} label={floor.label}>
                    {floor.flats.map((num) => {
                      const p = profiles.find((pr) => pr.flatNumber === num);
                      return (
                        <option key={num} value={num}>
                          Flat {num} {p ? `— ${p.ownerName}` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Card A: Family Tree for Selected/Own Flat */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Family Tree (Flat {activeFlatNumber})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Visible only to your flat, Admin, and Super Admin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFamilyForm((prev) => !prev)}
                  className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                >
                  {showFamilyForm ? "Close" : "+ Add Member"}
                </button>
              </div>

              {showFamilyForm && (
                <form
                  onSubmit={handleAddFamilyMember}
                  className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Member Name
                      </label>
                      <input
                        type="text"
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        placeholder="e.g. Riya Sharma"
                        required
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Relation
                      </label>
                      <select
                        value={memberRelation}
                        onChange={(e) =>
                          setMemberRelation(e.target.value as FamilyRelation)
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      >
                        {FAMILY_RELATIONS.map((rel) => (
                          <option key={rel} value={rel}>
                            {rel}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Age (Optional)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="120"
                        value={memberAge}
                        onChange={(e) => setMemberAge(e.target.value)}
                        placeholder="e.g. 28"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Phone (Optional)
                      </label>
                      <input
                        type="tel"
                        value={memberPhone}
                        onChange={(e) => setMemberPhone(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Occupation / School (Optional)
                      </label>
                      <input
                        type="text"
                        value={memberOccupation}
                        onChange={(e) => setMemberOccupation(e.target.value)}
                        placeholder="e.g. Software Engineer / Student"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {familyError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {familyError}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={familyBusy}
                      className="w-full sm:w-auto rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {familyBusy ? "Saving..." : "Save Family Member"}
                    </button>
                  </div>
                </form>
              )}

              {/* Visual Family Tree Nodes */}
              <div className="mt-4">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
                    Head / Primary Resident • Flat {activeFlatNumber}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {activeProfile?.ownerName ?? `Flat ${activeFlatNumber}`}
                    </span>
                    {activeProfile?.ownerPhone && (
                      <span className="font-mono text-xs text-slate-600">
                        {activeProfile.ownerPhone}
                      </span>
                    )}
                  </div>
                </div>

                {!activeProfile || activeProfile.familyMembers.length === 0 ? (
                  <div className="ml-4 mt-2 border-l-2 border-dashed border-slate-200 pl-4 py-3 text-xs text-slate-500">
                    No family members added yet. Tap &ldquo;+ Add Member&rdquo;
                    to build this flat&apos;s family tree.
                  </div>
                ) : (
                  <div className="ml-4 mt-2 border-l-2 border-indigo-200 pl-4 space-y-2.5">
                    {activeProfile.familyMembers.map((member) => (
                      <div
                        key={member.id}
                        className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {member.name}
                              </span>
                              <span className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                {member.relation}
                              </span>
                              {member.age && (
                                <span className="text-xs text-slate-500">
                                  {member.age} yrs
                                </span>
                              )}
                            </div>
                            {(member.occupation || member.phone) && (
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                                {member.occupation && (
                                  <span>{member.occupation}</span>
                                )}
                                {member.phone && (
                                  <span className="font-mono">
                                    {member.phone}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={familyBusy}
                            onClick={() => handleRemoveFamilyMember(member.id)}
                            className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Card B: Vehicle Details for Selected/Own Flat */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Vehicles (Flat {activeFlatNumber})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Shared across the building directory so residents can identify
                    parked vehicles.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVehicleForm((prev) => !prev)}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                >
                  {showVehicleForm ? "Close" : "+ Add Vehicle"}
                </button>
              </div>

              {showVehicleForm && (
                <form
                  onSubmit={handleAddVehicle}
                  className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Vehicle Type
                      </label>
                      <select
                        value={vehicleType}
                        onChange={(e) =>
                          setVehicleType(e.target.value as VehicleType)
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                      >
                        {VEHICLE_TYPES.map((vt) => (
                          <option key={vt} value={vt}>
                            {vt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Vehicle Number
                      </label>
                      <input
                        type="text"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value)}
                        placeholder="e.g. KA-01-AB-1234"
                        required
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Make / Model (Optional)
                      </label>
                      <input
                        type="text"
                        value={vehicleModel}
                        onChange={(e) => setVehicleModel(e.target.value)}
                        placeholder="e.g. Hyundai Creta"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Color & Parking (Optional)
                      </label>
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={vehicleColor}
                          onChange={(e) => setVehicleColor(e.target.value)}
                          placeholder="Color"
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={parkingSlot}
                          onChange={(e) => setParkingSlot(e.target.value)}
                          placeholder="Slot"
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono uppercase text-slate-900 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {vehicleError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {vehicleError}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={vehicleBusy}
                      className="w-full sm:w-auto rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {vehicleBusy ? "Saving..." : "Save Vehicle"}
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-4 space-y-2.5">
                {!activeProfile || activeProfile.vehicles.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                    No vehicles added for Flat {activeFlatNumber} yet.
                  </div>
                ) : (
                  activeProfile.vehicles.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {v.vehicleNumber}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              VEHICLE_BADGE_STYLES[v.vehicleType]
                            }`}
                          >
                            {v.vehicleType}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-600">
                          {[
                            v.model,
                            v.color,
                            v.parkingSlot ? `Slot ${v.parkingSlot}` : "",
                          ]
                            .filter(Boolean)
                            .join(" • ") || "Registered flat vehicle"}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={vehicleBusy}
                        onClick={() => handleRemoveVehicle(v.id)}
                        className="shrink-0 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Building-Wide Vehicle Directory (Available to EVERY Resident, Admin, Super Admin) */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Building Vehicle Directory (All 28 Flats)
              </h2>
              <p className="text-xs text-slate-500">
                Available to all residents — look up any vehicle number or
                parking slot ({filteredAllVehicles.length} of{" "}
                {allVehicles.length} vehicles).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <input
                type="search"
                value={vehicleSearch}
                onChange={(e) => setVehicleSearch(e.target.value)}
                placeholder="Search plate, model, flat, owner..."
                className="w-full sm:w-60 rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />

              <select
                value={vehicleTypeFilter}
                onChange={(e) =>
                  setVehicleTypeFilter(e.target.value as "all" | VehicleType)
                }
                aria-label="Filter vehicles by type"
                className="w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Vehicle Types</option>
                {VEHICLE_TYPES.map((vt) => (
                  <option key={vt} value={vt}>
                    {vt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredAllVehicles.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              No vehicles found matching your search.
            </div>
          ) : (
            filteredAllVehicles.map((row) => (
              <div key={row.vehicle.id} className="p-4 space-y-2 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {row.vehicle.vehicleNumber}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      VEHICLE_BADGE_STYLES[row.vehicle.vehicleType]
                    }`}
                  >
                    {row.vehicle.vehicleType}
                  </span>
                </div>

                <div className="text-xs text-slate-600">
                  {[
                    row.vehicle.model,
                    row.vehicle.color,
                    row.vehicle.parkingSlot
                      ? `Slot ${row.vehicle.parkingSlot}`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" • ") || "Registered vehicle"}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <span className="font-semibold text-slate-800">
                    Flat {row.flatNumber} • {row.ownerName}
                  </span>
                  {row.ownerPhone && (
                    <a
                      href={`tel:${row.ownerPhone}`}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono font-semibold text-emerald-800"
                    >
                      {row.ownerPhone}
                    </a>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Vehicle No.</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Model & Color</th>
                <th className="px-5 py-3">Parking Slot</th>
                <th className="px-5 py-3">Flat & Owner</th>
                <th className="px-5 py-3">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAllVehicles.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    No vehicles found matching your search.
                  </td>
                </tr>
              ) : (
                filteredAllVehicles.map((row) => (
                  <tr
                    key={row.vehicle.id}
                    className="bg-white hover:bg-slate-50/80"
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono font-bold text-slate-900">
                      {row.vehicle.vehicleNumber}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          VEHICLE_BADGE_STYLES[row.vehicle.vehicleType]
                        }`}
                      >
                        {row.vehicle.vehicleType}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      {[row.vehicle.model, row.vehicle.color]
                        .filter(Boolean)
                        .join(" • ") || "—"}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-slate-700">
                      {row.vehicle.parkingSlot || "—"}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-800 mr-2">
                        Flat {row.flatNumber}
                      </span>
                      <span className="text-xs font-medium text-slate-700">
                        {row.ownerName}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {row.ownerPhone ? (
                        <a
                          href={`tel:${row.ownerPhone}`}
                          className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          {row.ownerPhone}
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Building-Wide Family Trees (Strictly visible ONLY to Admin & Super Admin) */}
      {canViewAllFamilyTrees && (
        <section className="rounded-2xl border border-indigo-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 bg-indigo-50/40 p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    All 28 Flats Family Trees
                  </h2>
                  <span className="rounded-full border border-indigo-200 bg-indigo-100/70 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                    Admin & System Admin Only
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Private family records across all flats — hidden from regular
                  resident accounts.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                <input
                  type="search"
                  value={familySearch}
                  onChange={(e) => setFamilySearch(e.target.value)}
                  placeholder="Search flat, owner, or member..."
                  className="w-full sm:w-56 rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />

                <div className="flex items-center gap-2">
                  <select
                    value={String(familyFloorFilter)}
                    onChange={(e) =>
                      setFamilyFloorFilter(
                        e.target.value === "all"
                          ? "all"
                          : Number(e.target.value)
                      )
                    }
                    aria-label="Filter family trees by floor"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="all">All Floors</option>
                    {FLOORS.map((f) => (
                      <option key={f.floorNumber} value={f.floorNumber}>
                        {f.label}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyPopulatedTrees}
                      onChange={(e) => setOnlyPopulatedTrees(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    With members only
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredFamilyProfiles.length === 0 ? (
              <div className="col-span-full py-10 text-center text-sm text-slate-500">
                No matching flat family trees found.
              </div>
            ) : (
              filteredFamilyProfiles.map((p) => (
                <div
                  key={p.flatNumber}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                        Flat {p.flatNumber} • Floor {p.floorNumber}
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {p.ownerName}
                      </div>
                    </div>
                    {p.ownerPhone && (
                      <a
                        href={`tel:${p.ownerPhone}`}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-800"
                      >
                        {p.ownerPhone}
                      </a>
                    )}
                  </div>

                  {p.familyMembers.length === 0 ? (
                    <div className="ml-2 border-l-2 border-dashed border-slate-200 pl-3 py-1 text-xs text-slate-400">
                      No family members recorded
                    </div>
                  ) : (
                    <div className="ml-2 border-l-2 border-indigo-200 pl-3 space-y-1.5">
                      {p.familyMembers.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {m.name}
                            </span>
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              {m.relation}
                            </span>
                          </div>
                          {(m.age || m.occupation || m.phone) && (
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                              {m.age && <span>{m.age} yrs</span>}
                              {m.occupation && <span>• {m.occupation}</span>}
                              {m.phone && (
                                <a
                                  href={`tel:${m.phone}`}
                                  className="font-mono text-indigo-700 underline"
                                >
                                  {m.phone}
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
