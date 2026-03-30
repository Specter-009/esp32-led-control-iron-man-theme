# GALACTIC LIGHT CONTROL — PRO
## Complete Setup Guide

---

## WHAT YOU'LL NEED

- ESP32 development board (any variant with built-in LED on pin 2)
- Arduino IDE (v2.x recommended)
- A Wi-Fi network (2.4 GHz — ESP32 doesn't support 5 GHz)
- A modern web browser
- *(Optional)* A Supabase account for cloud logging

---

## PART 1 — ESP32 FIRMWARE

### Step 1: Install Arduino IDE
Download from [arduino.cc/en/software](https://arduino.cc/en/software)

### Step 2: Add ESP32 Board Support
1. Open **Arduino IDE → Preferences**
2. In *Additional Board Manager URLs*, paste:
   ```
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
3. Go to **Tools → Board → Board Manager**
4. Search **esp32** and install the package by *Espressif Systems*

### Step 3: Configure the Firmware
1. Open `GalacticLight.ino`
2. Find lines 16–17 and replace with your Wi-Fi credentials:
   ```cpp
   const char* SSID     = "YOUR_WIFI_SSID";
   const char* PASSWORD = "YOUR_WIFI_PASSWORD";
   ```
3. If your board's LED is on a different pin, change line 20:
   ```cpp
   const int LED_PIN = 2;  // change if needed
   ```

### Step 4: Upload to ESP32
1. **Tools → Board** → select your ESP32 variant (e.g., *ESP32 Dev Module*)
2. **Tools → Port** → select the COM port for your board
3. Click **Upload** (→ arrow icon)
4. Wait for *"Done uploading"*

### Step 5: Find Your IP Address
1. Open **Serial Monitor** (Tools → Serial Monitor or Ctrl+Shift+M)
2. Set baud rate to **115200**
3. Press the **RESET** button on your ESP32
4. Look for this line:
   ```
   [WiFi] IP Address: 192.168.1.XXX
   ```
5. **Copy this IP** — you'll need it for the dashboard.

---

## PART 2 — WEB DASHBOARD

### Option A: Open Locally (Simplest)
1. Place these 3 files in the same folder:
   - `index.html`
   - `style.css`
   - `app.js`
2. Open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari)

### Option B: Host on a Local Server (Recommended for Mobile)
If you want to use the dashboard on your phone:

```bash
# Using Python (if installed)
cd /path/to/your/dashboard/folder
python -m http.server 8080
```

Then open `http://YOUR_COMPUTER_IP:8080` on any device on the same network.

### Option C: Deploy Online
Upload the 3 files to any static hosting service:
- **Netlify** — drag-and-drop deployment at netlify.com
- **Vercel** — `vercel deploy`
- **GitHub Pages** — push to a repo and enable Pages

> ⚠️ **HTTPS Note**: If your dashboard is served over HTTPS, browsers will block
> requests to the ESP32's plain HTTP IP address (mixed content). For local use,
> open the dashboard via `http://` or use a local server.

---

## PART 3 — CONNECT THE DASHBOARD

1. Open the dashboard in your browser
2. In the **SYSTEM CONNECTION** panel:
   - Enter your ESP32 IP (from Serial Monitor)
   - Click **CONNECT**
3. If successful, the header badge turns green: **ONLINE**
4. The power button becomes active — tap to turn the LED on/off

---

## PART 4 — SUPABASE CLOUD LOGGING (Optional)

### Step 1: Create a Supabase Account
Go to [supabase.com](https://supabase.com) and sign up (free tier is enough).

### Step 2: Create a New Project
1. Click **New Project**
2. Give it a name (e.g., *galactic-light*)
3. Set a database password and choose a region close to you
4. Wait ~2 minutes for provisioning

### Step 3: Run the Schema
1. In your project, go to **SQL Editor** (left sidebar)
2. Click **New Query**
3. Open `supabase_schema.sql` from this package
4. Paste the entire contents and click **Run**
5. You should see: *"Success. No rows returned"*

### Step 4: Get Your Credentials
1. Go to **Settings → API** (left sidebar)
2. Copy:
   - **Project URL** (e.g., `https://xxxx.supabase.co`)
   - **Anon public** key (starts with `eyJ...`)

### Step 5: Connect in Dashboard
1. Paste the URL and key into the **SYSTEM CONNECTION** panel
2. Click **CONNECT DATABASE**
3. If successful, the button turns green: **DATABASE LINKED**
4. Every LED action is now logged to Supabase in real time

### View Your Logs in Supabase
Go to **Table Editor → light_logs** to browse all events, or run queries in the SQL Editor using the sample queries at the bottom of `supabase_schema.sql`.

---

## API REFERENCE

| Endpoint | Method | Description |
|---|---|---|
| `/status` | GET | Returns `{ state, blink, interval, delay }` |
| `/on` | GET | Turn LED ON |
| `/off` | GET | Turn LED OFF |
| `/toggle` | GET | Toggle LED state |
| `/blink?interval=500` | GET | Start blinking (interval in ms) |
| `/stop` | GET | Stop blinking, LED goes OFF |
| `/set-delay?value=200` | GET | Set extra delay between blink cycles |

Test any endpoint directly in your browser:
```
http://192.168.1.XXX/status
http://192.168.1.XXX/on
http://192.168.1.XXX/blink?interval=300
```

---

## TROUBLESHOOTING

| Problem | Solution |
|---|---|
| Can't upload firmware | Check USB cable, try a different port, hold BOOT button while uploading |
| Serial Monitor shows garbage | Set baud rate to exactly 115200 |
| ESP32 won't connect to Wi-Fi | Double-check SSID/password, ensure 2.4 GHz network |
| Dashboard shows OFFLINE | Confirm IP is correct, both devices on same network |
| Blink doesn't work | Check interval > 50 ms, click STOP before starting new blink |
| Supabase insert fails | Verify RLS policies were created, check anon key is correct |
| Mixed content error | Serve dashboard over HTTP (not HTTPS) when using local ESP32 |

---

## FILE STRUCTURE

```
GalacticLight/
├── GalacticLight.ino      ← Upload to ESP32
├── index.html             ← Dashboard UI
├── style.css              ← Styles
├── app.js                 ← JavaScript logic
├── supabase_schema.sql    ← Run once in Supabase SQL Editor
└── SETUP_GUIDE.md         ← This file
```

---

*GALACTIC LIGHT CONTROL — PRO v1.0*
