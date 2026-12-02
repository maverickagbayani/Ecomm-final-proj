// Seeds the database for the demo.
//
//   npm run seed               → replaces the stations only; bookings, customers and reports are kept
//   npm run seed:reset         → wipes EVERY collection, then adds the stations plus sample
//                                customers, bookings (with their slot holds) and reports
//                                (same as: npm run seed -- --reset)
//
// Uses MONGODB_URI from .env, so running it locally with the Atlas URI seeds the same
// database Render uses.
require('dotenv').config();
const mongoose = require('mongoose');
const { connect } = require('../server/db');
const { Station, Booking, SlotHold, Customer, Report } = require('../server/models');
const { planCharge } = require('../server/pricing');
const { manila, manilaMidnight, addMinutes } = require('../server/time');
const { SLOT_MINUTES } = require('../server/config');

const peso = (n) => Math.round(n * 100); // ₱ → centavos

// Sample listings for the GC2 demo. Locations are real Quezon City sites; plugs and prices are illustrative.
// Each connector is one physical plug. Type 2 AC: 7–22 kW. CCS2 DC: 50–120 kW.
const STATIONS = [
  {
    _id: 'up-town-center', name: 'UP Town Center', area: 'Diliman',
    address: 'UP Town Center, Katipunan Avenue, Diliman, Quezon City',
    coordinates: [121.0751, 14.6496], openHour: 10, closeHour: 21, price: 26,
    description: 'Basement parking, near the Katipunan entrance.',
    connectors: [['UPTC-DC1', 'CCS2', 60], ['UPTC-DC2', 'CCS2', 60], ['UPTC-AC1', 'Type2', 22], ['UPTC-AC2', 'Type2', 22]],
  },
  {
    _id: 'sm-north-edsa', name: 'SM City North EDSA', area: 'Bagong Pag-asa',
    address: 'SM City North EDSA, North Avenue cor. EDSA, Quezon City',
    coordinates: [121.0305, 14.6565], openHour: 10, closeHour: 22, price: 24,
    description: 'Fast-charging bays at the Annex parking, level 1.',
    connectors: [['SMNE-DC1', 'CCS2', 120], ['SMNE-DC2', 'CCS2', 120], ['SMNE-AC1', 'Type2', 11]],
  },
  {
    _id: 'eastwood-mall', name: 'Eastwood Mall', area: 'Bagumbayan',
    address: 'Eastwood Mall, Eastwood City, Libis, Quezon City',
    coordinates: [121.0803, 14.6097], openHour: 10, closeHour: 22, price: 0,
    description: 'Free charging for mall guests. The reservation fee still applies.',
    connectors: [['EWM-AC1', 'Type2', 22], ['EWM-AC2', 'Type2', 22], ['EWM-DC1', 'CCS2', 50]],
  },
  {
    _id: 'trinoma', name: 'TriNoma', area: 'Bagong Pag-asa',
    address: 'TriNoma, EDSA cor. North Avenue, Quezon City',
    coordinates: [121.0335, 14.6537], openHour: 10, closeHour: 22, price: 25,
    description: 'P2 parking, beside the Landmark entrance.',
    connectors: [['TRN-DC1', 'CCS2', 90], ['TRN-DC2', 'CCS2', 90], ['TRN-AC1', 'Type2', 22]],
  },
  {
    _id: 'gateway-araneta', name: 'Gateway Mall, Araneta City', area: 'Cubao',
    address: 'Gateway Mall, General Aguinaldo Avenue, Araneta City, Cubao, Quezon City',
    coordinates: [121.053, 14.622], openHour: 10, closeHour: 22, price: 24,
    description: 'Gateway 2 parking, level B1.',
    connectors: [['GWA-DC1', 'CCS2', 50], ['GWA-AC1', 'Type2', 7], ['GWA-AC2', 'Type2', 7]],
  },
  {
    _id: 'cloverleaf', name: 'Ayala Malls Cloverleaf', area: 'Balingasa',
    address: 'Ayala Malls Cloverleaf, A. Bonifacio Avenue, Balintawak, Quezon City',
    coordinates: [121.0048, 14.657], openHour: 10, closeHour: 21, price: 27,
    description: 'Open-air parking near the NLEX exit.',
    connectors: [['CLV-DC1', 'CCS2', 60], ['CLV-AC1', 'Type2', 22]],
  },
  {
    _id: 'vertis-north', name: 'Ayala Malls Vertis North', area: 'Bagong Pag-asa',
    address: 'Ayala Malls Vertis North, North Avenue, Quezon City',
    coordinates: [121.037, 14.651], openHour: 10, closeHour: 22, price: 26,
    description: 'Level 2 parking, EV-reserved row.',
    connectors: [['VRT-DC1', 'CCS2', 120], ['VRT-AC1', 'Type2', 22], ['VRT-AC2', 'Type2', 22]],
  },
  {
    _id: 'qc-hall', name: 'Quezon City Hall EV Parking', area: 'Diliman',
    address: 'Quezon City Hall Compound, Elliptical Road, Diliman, Quezon City',
    coordinates: [121.05, 14.6466], openHour: 7, closeHour: 19, price: 0,
    description: 'Free public AC charging in the city hall compound.',
    connectors: [['QCH-AC1', 'Type2', 7], ['QCH-AC2', 'Type2', 7]],
  },
  {
    _id: 'commonwealth-hub', name: 'Commonwealth Ave 24/7 Charging Hub', area: 'Batasan Hills',
    address: 'Commonwealth Avenue, Batasan Hills, Quezon City',
    coordinates: [121.087, 14.689], openHour: 0, closeHour: 24, price: 28,
    description: 'Roadside DC fast charging, open 24/7. Good for trips heading north.',
    connectors: [['CWH-DC1', 'CCS2', 120], ['CWH-DC2', 'CCS2', 120]],
  },
  {
    _id: 'robinsons-magnolia', name: 'Robinsons Magnolia', area: 'New Manila',
    address: 'Robinsons Magnolia, Aurora Boulevard cor. Doña Hemady, New Manila, Quezon City',
    coordinates: [121.0365, 14.6152], openHour: 10, closeHour: 21, price: 25,
    description: 'Basement 1 parking, near the elevators.',
    connectors: [['RMG-AC1', 'Type2', 22], ['RMG-AC2', 'Type2', 22], ['RMG-DC1', 'CCS2', 50]],
  },
];

const TYPE_LABEL = { CCS2: 'CCS2 DC', Type2: 'Type 2 AC' };

// ['UPTC-DC1', 'CCS2', 60] → { connectorId, label: 'CCS2 DC #1', type, kw }
function toDocs() {
  return STATIONS.map(({ coordinates, price, connectors, ...s }) => {
    const countByType = {};
    return {
      ...s,
      location: { type: 'Point', coordinates },
      pricePerKwhCents: peso(price),
      connectors: connectors.map(([connectorId, type, kw]) => {
        countByType[type] = (countByType[type] || 0) + 1;
        return { connectorId, label: `${TYPE_LABEL[type]} #${countByType[type]}`, type, kw };
      }),
    };
  });
}

// ---------- Sample data (only added with --reset) ----------

// bonusPoints: Watt Credits on top of what their bookings earned, so the demo can pay with credits.
const CUSTOMERS = [
  { name: 'Juan dela Cruz', email: 'juan.delacruz@example.com', bonusPoints: 0 },
  { name: 'Maria Santos', email: 'maria.santos@example.com', bonusPoints: 500 },
  { name: 'Paolo Reyes', email: 'paolo.reyes@example.com', bonusPoints: 0 },
  { name: 'Angela Garcia', email: 'angela.garcia@example.com', bonusPoints: 0 },
  { name: 'Miguel Bautista', email: 'miguel.bautista@example.com', bonusPoints: 0 },
];

const CARS = {
  atto3: { model: 'BYD Atto 3', batteryKwh: 60.5, maxKw: 88 },
  dolphin: { model: 'BYD Dolphin', batteryKwh: 44.9, maxKw: 60 },
  ioniq5: { model: 'Hyundai Ioniq 5', batteryKwh: 72.6, maxKw: 220 },
  leaf: { model: 'Nissan Leaf', batteryKwh: 40, maxKw: 50 },
  model3: { model: 'Tesla Model 3', batteryKwh: 60, maxKw: 170 },
  ev6: { model: 'Kia EV6', batteryKwh: 77.4, maxKw: 233 },
};

// day: days from today (negative = past, 0 = today). time: Manila clock time, on :00 or :30.
// Each booking must fit inside the station's opening hours.
const BOOKINGS = [
  { who: 0, car: 'atto3', station: 'sm-north-edsa', plug: 'SMNE-DC1', day: -6, time: '11:00', from: 15, to: 85, pay: 'GCash' },
  { who: 1, car: 'ioniq5', station: 'up-town-center', plug: 'UPTC-DC1', day: -5, time: '14:30', from: 20, to: 80, pay: 'Card' },
  { who: 2, car: 'leaf', station: 'qc-hall', plug: 'QCH-AC1', day: -4, time: '09:00', from: 30, to: 90, pay: 'Maya Wallet' },
  { who: 3, car: 'model3', station: 'commonwealth-hub', plug: 'CWH-DC1', day: -3, time: '22:30', from: 10, to: 80, pay: 'GCash' },
  { who: 4, car: 'ev6', station: 'trinoma', plug: 'TRN-DC1', day: -2, time: '16:00', from: 25, to: 90, pay: 'Card' },
  { who: 0, car: 'atto3', station: 'eastwood-mall', plug: 'EWM-AC1', day: -2, time: '18:00', from: 40, to: 80, pay: 'GCash' },
  { who: 1, car: 'ioniq5', station: 'eastwood-mall', plug: 'EWM-DC1', day: -1, time: '12:00', from: 30, to: 80, pay: 'Watt Credits' },
  { who: 4, car: 'ev6', station: 'vertis-north', plug: 'VRT-DC1', day: -1, time: '15:30', from: 20, to: 85, pay: 'GCash' },
  { who: 2, car: 'dolphin', station: 'gateway-araneta', plug: 'GWA-DC1', day: -1, time: '19:30', from: 20, to: 70, pay: 'Maya Wallet', cancelled: true },
  { who: 3, car: 'model3', station: 'robinsons-magnolia', plug: 'RMG-DC1', day: 0, time: '13:00', from: 35, to: 85, pay: 'GCash' },
  { who: 4, car: 'ev6', station: 'sm-north-edsa', plug: 'SMNE-DC2', day: 0, time: '17:30', from: 20, to: 80, pay: 'Card' },
  { who: 0, car: 'atto3', station: 'cloverleaf', plug: 'CLV-DC1', day: 1, time: '10:30', from: 15, to: 90, pay: 'GCash' },
  { who: 2, car: 'leaf', station: 'up-town-center', plug: 'UPTC-AC1', day: 1, time: '15:00', from: 50, to: 100, pay: 'Maya Wallet' },
  { who: 1, car: 'ioniq5', station: 'commonwealth-hub', plug: 'CWH-DC2', day: 2, time: '23:00', from: 10, to: 80, pay: 'Card' },
  { who: 3, car: 'dolphin', station: 'trinoma', plug: 'TRN-AC1', day: 3, time: '11:30', from: 30, to: 75, pay: 'GCash' },
];

const REPORTS = [
  { station: 'gateway-araneta', issueType: 'Broken charger', who: 2, day: -3, resolvedDay: -1,
    description: 'GWA-DC1 screen stayed black and would not start a session.' },
  { station: 'sm-north-edsa', issueType: 'Socket blocked', who: 0, day: -1,
    description: 'A non-EV car was parked in the SMNE-AC1 bay for over an hour.' },
  { station: 'qc-hall', issueType: 'Station closed', who: null, day: -2,
    description: 'Gate to the EV parking was locked at 5 PM even though it should close at 7 PM.' },
  { station: 'up-town-center', issueType: 'Payment problem', who: 1, day: 0,
    description: 'Charged twice for the reservation fee through GCash.' },
];

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const sampleRef = (i) => 'WS-DEMO' + REF_CHARS[i % REF_CHARS.length];

// Manila date 'YYYY-MM-DD', `days` from today
const manilaDay = (days) => manila(addMinutes(new Date(), days * 24 * 60)).date;

// '14:30' on day d (Manila) → UTC Date
function slotAt(day, time) {
  const [h, m] = time.split(':').map(Number);
  return addMinutes(manilaMidnight(manilaDay(day)), h * 60 + m);
}

// Builds booking documents with the same math the API uses (server/pricing.js).
function buildBookings(stations) {
  const byId = new Map(stations.map((s) => [s._id, s]));
  return BOOKINGS.map((b, i) => {
    const station = byId.get(b.station);
    const plug = station.connectors.find((c) => c.connectorId === b.plug);
    const car = CARS[b.car];
    const customer = CUSTOMERS[b.who];
    const slotStart = slotAt(b.day, b.time);
    const plan = planCharge({
      batteryKwh: car.batteryKwh, maxKw: car.maxKw, startPct: b.from, targetPct: b.to,
      chargerKw: plug.kw, pricePerKwhCents: station.pricePerKwhCents, slotStart, paymentMethod: b.pay,
    });
    return {
      ref: sampleRef(i),
      stationId: station._id, stationName: station.name,
      connectorId: plug.connectorId, connectorLabel: plug.label, connectorType: plug.type, connectorKw: plug.kw,
      customer: { name: customer.name, email: customer.email },
      paymentMethod: b.pay,
      vehicle: { ...car },
      startPct: b.from, targetPct: b.to,
      kwh: plan.kwh, chargeKw: plan.speedKw,
      slotStart, slotEnd: plan.slotEnd, slotCount: plan.slotCount, chargingMinutes: plan.minutes,
      pricePerKwhCents: station.pricePerKwhCents,
      ...plan.bill,
      status: b.cancelled ? 'cancelled' : 'confirmed',
      createdAt: addMinutes(slotStart, -(2 * 24 * 60)), // booked two days before the slot
    };
  });
}

// One hold per 30-minute slot of each confirmed booking (cancelled bookings free their slots).
function buildHolds(bookings) {
  return bookings
    .filter((b) => b.status === 'confirmed')
    .flatMap((b) => Array.from({ length: b.slotCount }, (_, k) => {
      const start = addMinutes(b.slotStart, k * SLOT_MINUTES);
      return { stationId: b.stationId, connectorId: b.connectorId, start, date: manila(start).date, bookingId: b._id };
    }));
}

// Watt Credits = bonus + earned − redeemed, over confirmed bookings.
function buildCustomers(bookings) {
  return CUSTOMERS.map((c) => {
    const mine = bookings.filter((b) => b.customer.email === c.email && b.status === 'confirmed');
    const points = mine.reduce((n, b) => n + b.pointsEarned - b.pointsRedeemed, c.bonusPoints);
    const first = mine.reduce((d, b) => (b.createdAt < d ? b.createdAt : d), new Date());
    return { name: c.name, email: c.email, points: Math.max(0, points), createdAt: first };
  });
}

function buildReports(stations) {
  const byId = new Map(stations.map((s) => [s._id, s]));
  return REPORTS.map((r) => {
    const who = r.who === null ? null : CUSTOMERS[r.who];
    const resolved = r.resolvedDay !== undefined;
    return {
      stationId: r.station, stationName: byId.get(r.station).name,
      issueType: r.issueType, description: r.description,
      reporterName: who ? who.name : '', reporterEmail: who ? who.email : '',
      status: resolved ? 'resolved' : 'open',
      createdAt: slotAt(r.day, '10:00'),
      resolvedAt: resolved ? slotAt(r.resolvedDay, '15:00') : null,
    };
  });
}

async function seedSamples(stations) {
  const bookings = await Booking.insertMany(buildBookings(stations));
  const holds = await SlotHold.insertMany(buildHolds(bookings));
  const customers = await Customer.insertMany(buildCustomers(bookings));
  const reports = await Report.insertMany(buildReports(stations));
  console.log(`Seeded ${customers.length} customers, ${bookings.length} bookings, ${holds.length} slot holds, ${reports.length} reports.`);
}

async function main() {
  const reset = process.argv.includes('--reset');
  await connect();
  console.log(`Connected to database "${mongoose.connection.name}".`);

  if (reset) {
    const [b, h, c, r] = await Promise.all([
      Booking.deleteMany({}), SlotHold.deleteMany({}), Customer.deleteMany({}), Report.deleteMany({}),
    ]);
    console.log(`--reset: deleted ${b.deletedCount} bookings, ${h.deletedCount} slot holds, ${c.deletedCount} customers, ${r.deletedCount} reports.`);
  }

  await Station.deleteMany({});
  const docs = await Station.insertMany(toDocs());
  const plugs = docs.reduce((n, d) => n + d.connectors.length, 0);
  console.log(`Seeded ${docs.length} stations with ${plugs} plugs.`);

  if (reset) await seedSamples(docs);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
