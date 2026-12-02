# WattSpot

EV charging-slot booking for Quezon City (ITMGT 45.03, GC2). Drivers browse stations, pick a plug and a time slot, book it, and earn Watt Credits.

**What makes WattSpot different:** it books only as much time as your car needs. It works out the charge time from your battery % and holds just those 30-minute slots, so the next driver isn't blocked by a guess. The rule is in `chargingWindow()` in `server/pricing.js`. For example, a 60 kWh car on a 50 kW plug going from 50% to 60% holds 1 slot, and the same car going from 10% to 90% holds 2.

## Try it without installing anything

The app is deployed at **https://wattspot-test.onrender.com**.

It runs on Render's free tier, which sleeps after about 15 minutes without visitors. If the first page takes 20 to 60 seconds to load, it is waking up. Wait, then refresh.

A quick test of the main flow:

1. Click **Browse stations** and open any station.
2. Pick a plug and an open start time, and enter your car's battery size and charge levels.
3. Add it to the cart, check out with a made-up name and email, and pay (payment is simulated).
4. The confirmation page loads the saved booking from the database. Refresh it and it is still there.
5. Try to book the same plug and time again with a different email: it is refused with a reason on screen, because the slot is already held (409). Nothing extra is saved.
6. The owner screen is at **https://wattspot-test.onrender.com/owner/owner.html**. It shows the new booking.

## Stack

- **Node.js 24 and Express 5**: one web service that serves both the API (`/api/...`) and the pages.
- **MongoDB Atlas, through Mongoose 9**: stores stations, bookings, slot holds, customers and reports.
- **Plain HTML, CSS and JavaScript with `fetch`**: the front end. It will move to React for the Final Project.

## Run it locally

1. Install Node.js 24 from https://nodejs.org (check with `node -v`), then download the project:
   ```bash
   git clone https://github.com/maverickagbayani/Ecomm-final-proj.git
   cd Ecomm-final-proj
   ```
2. Install the dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Then open `.env` and set `MONGODB_URI`. The database link is not in this repo, because it contains a password. Either ask the team for it, or make your own free database:
   - Sign up at https://www.mongodb.com/cloud/atlas and create a free **M0** cluster.
   - Under **Database Access**, add a database user with a password.
   - Under **Network Access**, add your IP address (or `0.0.0.0/0`).
   - Click **Connect → Drivers**, copy the connection string, put your password in it, and add `/wattspot` before the `?`. It looks like `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/wattspot?retryWrites=true&w=majority`.
   - Paste it after `MONGODB_URI=` with no quotes or spaces.

   `MAPBOX_TOKEN` is optional. Without it, everything works except the map page, which shows a message instead of the map.
4. Seed the stations. This adds 10 Quezon City stations with 28 plugs. Skip this if you are using the team's database, which is already seeded:
   ```bash
   npm run seed
   ```
   `npm run seed -- --reset` also deletes every booking, slot hold, customer and report. Only run it on the team's shared database if everyone agrees, because it erases all real test bookings.
5. Start the server:
   ```bash
   npm start
   ```
   The terminal should say `Server running at http://localhost:3000`. Then open http://localhost:3000. Use `npm run dev` to restart automatically when files change.

## Environment variables

| Name | What it is |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string (required) |
| `MAPBOX_TOKEN` | Mapbox public token for the map page |
| `PORT` | Port to listen on (Render sets this itself) |

## Deploy on Render

One **Web Service** serves both the API and the pages.

1. In MongoDB Atlas, go to **Network Access** and add `0.0.0.0/0`. Render's free tier has no fixed IP address.
2. In Render, choose **New → Web Service** and connect the GitHub repo, branch `main`.
3. Use these settings:

   | Setting | Value |
   |---|---|
   | Language | Node |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Health Check Path | `/api/health` |
   | Instance type | Free |

4. Under **Environment**, add:
   - `MONGODB_URI`: your Atlas connection string, pasted without quotes
   - `NODE_ENV`: `production`
   - `MAPBOX_TOKEN`: optional, for the map view

   Don't set `PORT`; Render sets it, and `server.js` reads `process.env.PORT`.
5. Deploy. Render redeploys automatically whenever something is merged into `main`.

The live site uses the same Atlas database as your local `.env`, so the stations seeded with `npm run seed` are already there. The free tier sleeps when idle, so the first visit after a while can take up to a minute.

## Database (MongoDB collections)

| Collection | Key fields |
|---|---|
| `stations` | `_id` (slug), name, address, area, location (GeoJSON point, 2dsphere index), openHour, closeHour, pricePerKwhCents, connectors[] `{connectorId, label, type, kw}` |
| `bookings` | ref, stationId, connectorId, customer `{name, email}`, vehicle `{model, batteryKwh, maxKw}`, startPct, targetPct, kwh (estimated), chargeKw, paymentMethod, slotStart, slotEnd, slotCount, chargingMinutes, amounts in centavos, pointsEarned, pointsRedeemed, status, createdAt |
| `slotholds` | stationId, connectorId, start, date, bookingId. **Unique index on (connectorId, start)** |
| `customers` | email (unique), name, points |
| `reports` | stationId, stationName, issueType, description, reporter, status, createdAt, resolvedAt |

Each connector is one physical plug. A booking holds one `slotholds` document for every 30-minute slot it covers. The booking and its holds are saved in one transaction. If another booking already holds any of those slots, the unique index rejects the insert and the API answers **409**.

**How a charge is planned** (in `planCharge`, `server/pricing.js`):

- Energy (kWh) = battery capacity × (target % − battery now %)
- Charging speed = the lower of the plug's kW and the car's max kW
- Charge time = energy ÷ speed, rounded up to whole 30-minute slots
- Total = ₱50 reservation fee + energy × station ₱/kWh + ₱100 refundable deposit

For example, a BYD Atto 3 (60.5 kWh, 88 kW max) going from 15% to 85% at SM North EDSA (120 kW, ₱24/kWh) needs 42.35 kWh. At 88 kW that takes 29 minutes, so it holds one slot. The bill is ₱1,016.40 + ₱50 + ₱100 = ₱1,166.40.

All money and charging-time math is in `server/pricing.js`. Every business rule (fees, slot length, points rate) is in `server/config.js`.
