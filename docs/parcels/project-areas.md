# Parcel: Project Areas

An overarching place for units that are managed together, such as a landscape, a transfrontier area, or one organisation's project area.

*Started 17 December 2026 as notes, while defining [Management Units](../archive/parcels/management-units.md). Not defined yet. It follows that parcel.*

## Example

A national park, a nature reserve and a hunting area that all belong to one Nord-Ubangi project area. Each has its own boundary and designation, and all three stay management units. The project area lists them on its profile, and each unit's profile names the project area.

The first two come from [Central African Units](../archive/parcels/central-african-units.md): Nord Ubangi Forest (the six Likame-Liango-Loba and Kambe-Eredika units) and Chinko (the Chinko area's park, hunting sectors and community zones).

## Design so far

- A project area is a place of its own type, with its own boundary and profile. It is not a legal designation, so it is not an additional designation ([decision record 25](../database/decisions.md#25-management-units-and-additional-designations)).
- A link of its own joins a unit to a project area. `part_of` means an official administrative hierarchy today, so either its meaning widens or a new type is added.
- On the map it is an outline that can be turned on, so it does not bring overlap back.
- If the bigger area is a legal designation, it is an additional designation of its units instead.

## Open questions

- Where a boundary comes from: uploaded, drawn, or the union of the units.
- How an admin adds a place that no source has. Nothing does this yet.
- Which project areas come first.

## Tasks

None yet.
