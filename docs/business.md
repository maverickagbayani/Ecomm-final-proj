# WattSpot Business & Money Rules

## 1. Booking Fees & Platform Revenue
- Code: `RESERVATION_FEE_CENTS` (`server/config.js`, line 19), `DEPOSIT_CENTS` (`server/config.js`, line 20), and `calculateOrder()` (`server/pricing.js`, lines 32–37)
- Every booking charges three amounts: the energy cost (`chargingCents`), a flat ₱50 reservation fee (`RESERVATION_FEE_CENTS = 5000`), and a ₱100 refundable overstay deposit (`DEPOSIT_CENTS = 10000`).
- Because the ₱100 deposit is refunded after the session, `calculateOrder()` subtracts it when computing the revenue (`revenueCents = totalCents - depositCents`). The ₱50 reservation fee is fixed per booking fee.

## 2. Watt Credits & Off-Peak Multiplier
- Code: `POINTS_PER_PESO`, `OFF_PEAK_MULTIPLIER`, `OFF_PEAK_START_HOUR`, `OFF_PEAK_END_HOUR`, and `POINT_VALUE_CENTS` (`server/config.js`, lines 23–27), applied in `calculateOrder()` (`server/pricing.js`, lines 39–45)
- Drivers earn 1 Watt Credit per ₱50 spent on electricity (`POINTS_PER_PESO = 0.02`)
    - 1 credit equals ₱1 toward future bookings (`POINT_VALUE_CENTS = 100`).
    - Credits are only calculated on `chargingCents` (not on the reservation fee or deposit)
    - bookings paid with Watt Credits earn `0` new credits.
- During off-peak hours from 10:00 PM to 6:00 AM (`OFF_PEAK_START_HOUR = 22` to `OFF_PEAK_END_HOUR = 6`), credits are multiplied by `OFF_PEAK_MULTIPLIER`, now `1.5` (it was `2` before the decision in section 3).
  
- Worked example (36 kWh charge at ₱26/kWh = ₱936 charging subtotal):
  - Peak hours (`×1`): `Math.floor(936 * 0.02 * 1)` = 18 Watt Credits (₱18 value, covering 36% of the ₱50 reservation fee).
  - Off-peak hours (`×1.5`): `Math.floor(936 * 0.02 * 1.5)` = 28 Watt Credits (₱28 value, covering 56% of the ₱50 reservation fee). Before the decision in section 3, `×2` gave 37 credits (74%).

## 3. Business Decision
- Lower `OFF_PEAK_MULTIPLIER` in `server/config.js` (line 24) from 2 to 1.5
- At `×2`, a single 36 kWh off-peak session gives back ₱37 in credits. This covers 74% of the ₱50 reservation fee.
- Changing `OFF_PEAK_MULTIPLIER` to `1.5` yields `Math.floor(936 * 0.02 * 1.5)` = 28 Watt Credits (₱28 value, or 56% of the ₱50 reservation fee). This still rewards drivers for shifting to overnight hours while preserving ₱9 more margin per 36 kWh booking.
