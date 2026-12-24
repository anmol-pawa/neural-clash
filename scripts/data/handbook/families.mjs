// Handbook families: documents that share a skeleton on purpose (service cards, plan tables, office guides). Real knowledge
// bases are full of these near-duplicates, and they are what makes "which service / which office?" questions hard to
// retrieve. Output is the same source markup as the .md files, so facts are still marked where they are stated.

// name, owner team, tier, home region, second region, storage, latency target, depends on, purpose
const SERVICES = [
  ["auth-gate", "Security", 1, "Oslo", "Porto", "session store, 12 hours", "80 ms", "config-store", "signs people and programs in, and checks every request for a valid session"],
  ["ledger", "Finance", 1, "Porto", "Oslo", "relational database", "200 ms", "audit-log", "counts usage, writes invoices and takes payments"],
  ["embed-worker", "Research", 2, "Oslo", "none", "no storage of its own", "900 ms", "tide-ingest", "turns passages of text into vectors"],
  ["inference-router", "Research", 1, "Oslo", "Nagoya", "in-memory cache", "50 ms", "auth-gate", "sends each model request to a machine that can answer it soonest"],
  ["tide-ingest", "Data", 2, "Porto", "none", "staging disk", "500 ms", "auth-gate", "receives uploads, checks them and cuts them into blocks"],
  ["search-index", "Data", 2, "Oslo", "Porto", "vector and word indexes", "120 ms", "embed-worker", "finds passages by words and by meaning"],
  ["notify-relay", "Platform", 3, "Porto", "none", "message queue", "2 seconds", "config-store", "sends email and mobile messages to customers and staff"],
  ["config-store", "Platform", 1, "Oslo", "Porto and Nagoya", "five replicated copies", "20 ms", "nothing", "holds the settings that every other service reads"],
  ["media-resizer", "Product", 3, "Porto", "none", "object store", "3 seconds", "tide-ingest", "makes small versions of uploaded pictures"],
  ["job-scheduler", "Platform", 2, "Oslo", "Nagoya", "relational database", "1 second", "config-store", "starts jobs at set times and retries the ones that fail"],
  ["audit-log", "Security", 1, "Porto", "Oslo", "append-only files", "300 ms", "auth-gate", "records who did what, and when, in a form that cannot be edited"],
  ["edge-sync", "Product", 2, "Nagoya", "Oslo", "device mailboxes", "700 ms", "auth-gate", "collects results from handheld devices when they come back online"],
];

// id, name, unit, [starter, team, enterprise] price, [starter, team] limit, old [starter, team] limit or null
const PLANS = [
  ["glowpad", "Glowpad", "devices", [20, 95, 480], ["3", "25"], null],
  ["tidepool", "Tidepool", "GB stored", [15, 120, 700], ["200", "5,000"], ["100", "2,000"]],
  ["emberline", "Emberline", "requests a minute", [30, 240, 1500], ["60", "900"], ["40", "600"]],
  ["quillcast", "Quillcast", "live prompts", [12, 80, 390], ["10", "150"], null],
  ["lanternwatch", "Lanternwatch", "watched models", [18, 110, 620], ["2", "30"], ["1", "20"]],
  ["mossgraph", "Mossgraph", "documents", [25, 180, 990], ["10,000", "400,000"], ["5,000", "250,000"]],
  ["fernloom", "Fernloom", "raters", [16, 105, 560], ["5", "60"], null],
  ["copperkite", "Copperkite", "packing runs a month", [22, 140, 760], ["20", "350"], null],
];

// city, address note, floor, opening hours, wifi network, visitor notice, quiet room, lunch, emergency point
const OFFICES = [
  ["Oslo", "beside the tram stop at the old rope factory", "fourth floor", "07:00 to 20:00", "lumen-fjord", "one day", "Birch", "11:30", "the square by the fountain"],
  ["Porto", "in the yellow warehouse above the river", "second floor", "08:00 to 21:00", "lumen-douro", "two days", "Cork", "13:00", "the upper car park"],
  ["Nagoya", "opposite the science museum gardens", "ninth floor", "08:30 to 19:30", "lumen-crane", "three days", "Cedar", "12:00", "the east garden gate"],
  ["Leeds", "in the canal building with the green doors", "first floor", "07:30 to 19:00", "lumen-canal", "one day", "Heather", "12:30", "the towpath by the bridge"],
  ["Montevideo", "one street back from the seafront", "third floor", "09:00 to 20:30", "lumen-plata", "two days", "Ceibo", "13:30", "the corner of the plaza"],
  ["Accra", "next to the teaching hospital library", "fifth floor", "07:00 to 18:30", "lumen-kente", "four days", "Shea", "12:15", "the lawn behind the library"],
];

const service = ([n, team, tier, home, second, store, latency, dep, purpose]) => `=== svc-${n} | Service card: ${n} | ${team} | 2026-06-01 | 2
The ${n} service ${purpose}.
## Ownership
The [[svc.${n}.owner:${team} team]] owns ${n}. It is a [[svc.${n}.tier:Tier ${tier}]] service, so the on-call policy for that tier applies.
## Where it runs
Main region: [[svc.${n}.region:${home}]]. Standby region: [[svc.${n}.standby:${second}]]. Storage: ${store}.
## Targets
95 of 100 requests should finish within [[svc.${n}.latency:${latency}]].
## Depends on
${dep === "nothing" ? `The ${n} service depends on [[svc.${n}.dep:nothing]] else, and must stay that way.` : `If [[svc.${n}.dep:${dep}]] is down, ${n} stops working too. Check it first.`}
## Keeping this card up to date
The owner reads this card after every incident and at each access review. If something here is wrong, change it the same day and tell the on-call channel. Runbooks are listed under the service name in the handbook.
`;

const plan = ([id, name, unit, price, lim, old]) => {
  const v = (i) => `${lim[i]} ${unit}${old ? `|${old[i]} ${unit}` : ""}`;
  return `=== plan-${id} | ${name} plans and limits | Product | 2026-06-15 | ${old ? "2 | 2025-02-01" : "1"}
Prices are in credits per month and are charged per workspace.
## Plans
| Plan | Price | Included |
| --- | --- | --- |
| Starter | [[plan.${id}.starter.price:${price[0]} credits]] | [[plan.${id}.starter.limit:${v(0)}]] |
| Team | [[plan.${id}.team.price:${price[1]} credits]] | [[plan.${id}.team.limit:${v(1)}]] |
| Enterprise | [[plan.${id}.ent.price:${price[2]} credits]] | Agreed in the contract |
## Going over the limit
We warn the workspace owner at 80% and again at 100%. Nothing is switched off without a person at Lumen Labs speaking to the customer first.
## Changing plan
The workspace owner changes ${name} plans under Settings, then Billing. Uptime promises for each plan are in the Service credits policy.
`;
};

const office = ([city, where, floor, hours, wifi, notice, room, lunch, point]) => `=== office-${city.toLowerCase()} | ${city} office guide | Facilities | 2026-02-01 | 1
The ${city} office is ${where}. Reception is on the [[office.${city.toLowerCase()}.floor:${floor}]].
## Opening hours
Doors open from [[office.${city.toLowerCase()}.hours:${hours}]] on working days. Outside those hours your security key opens the side entrance.
## Wifi and rooms
Staff use the [[office.${city.toLowerCase()}.wifi:${wifi}]] network. The quiet room is called [[office.${city.toLowerCase()}.quiet:${room}]] and cannot be booked. Lunch is served at [[office.${city.toLowerCase()}.lunch:${lunch}]].
## Visitors
Register visitors at least [[office.${city.toLowerCase()}.visitors:${notice}]] ahead. Visitors stay with their host and use the guest network.
## Emergencies
Leave by the nearest stairs and meet at [[office.${city.toLowerCase()}.meeting:${point}]]. Do not use the lifts.
`;

/** Every family document, as handbook source markup. */
export const familySource = () => [...SERVICES.map(service), ...PLANS.map(plan), ...OFFICES.map(office)].join("");
