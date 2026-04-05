/*
 * =====================================================
 *   GALACTIC LIGHT CONTROL — PRO
 *   ESP32 Firmware v1.0
 *   Author: Galactic Systems
 * =====================================================
 *   Features:
 *    - Wi-Fi HTTP server on port 80
 *    - LED control: ON / OFF / Toggle / Blink
 *    - Non-blocking timing via millis()
 *    - CORS-enabled API for dashboard access
 * =====================================================
 */

#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>

// ── Wi-Fi Credentials ────────────────────────────────
const char* SSID     = "YOUR_WIFI_SSID";
const char* PASSWORD = "YOUR_WIFI_PASSWORD";

// ── Supabase Credentials ─────────────────────────────
const char* SUPABASE_URL = "https://soqykzldzbrgroubdcnu.supabase.co";
const char* SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvcXlremxkemJyZ3JvdWJkY251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ4NzQ4MTQsImV4cCI6MjA5MDQ1MDgxNH0.c5xvruvCAnLQxe_dGj7MklyZ8m9oS59GuY55ENGqYFk";

// ── Hardware ─────────────────────────────────────────
const int LED_PIN = 2;   // Built-in LED on most ESP32 boards

// ── Server ───────────────────────────────────────────
WebServer server(80);

// ── State ────────────────────────────────────────────
bool ledState       = false;   // Current LED physical state
bool blinkMode      = false;   // Whether blink mode is active
unsigned long blinkInterval = 500;  // ms between blinks
unsigned long delayValue    = 0;    // extra delay between toggles
unsigned long lastToggleTime = 0;   // last millis() blink toggle

// ─────────────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────────────

/** Apply LED state to hardware */
void applyLED(bool state) {
  ledState = state;
  digitalWrite(LED_PIN, state ? HIGH : LOW);
}

/** Add CORS + JSON headers to every response */
void setCORSHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Content-Type", "application/json");
}

/** Build a standard JSON status response */
String buildStatus() {
  String json = "{";
  json += "\"state\":\"" + String(ledState ? "ON" : "OFF") + "\",";
  json += "\"blink\":" + String(blinkMode ? "true" : "false") + ",";
  json += "\"interval\":" + String(blinkInterval) + ",";
  json += "\"delay\":" + String(delayValue);
  json += "}";
  return json;
}

/** Log action to Supabase */
void logToSupabase(String action) {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(String(SUPABASE_URL) + "/rest/v1/light_logs");
    http.addHeader("apikey", SUPABASE_KEY);
    http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("Prefer", "return=minimal");

    String json = "{\"action\":\"" + action + "\",";
    json += "\"state\":\"" + String(ledState ? "ON" : "OFF") + "\",";
    json += "\"interval\":" + (blinkMode ? String(blinkInterval) : "null") + ",";
    json += "\"delay\":" + String(delayValue) + "}";

    int code = http.POST(json);
    if (code > 0) {
      Serial.println("[Supabase] Logged: " + action + " (HTTP " + String(code) + ")");
    } else {
      Serial.println("[Supabase] Error: " + http.errorToString(code));
    }
    http.end();
  }
}

// ─────────────────────────────────────────────────────
//  ROUTE HANDLERS
// ─────────────────────────────────────────────────────

/** OPTIONS preflight for CORS */
void handleOptions() {
  setCORSHeaders();
  server.send(204, "text/plain", "");
}

/** GET /on — Turn LED ON, exit blink mode */
void handleOn() {
  blinkMode = false;
  applyLED(true);
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
  Serial.println("[API] LED turned ON");
  logToSupabase("ON");
}

/** GET /off — Turn LED OFF, exit blink mode */
void handleOff() {
  blinkMode = false;
  applyLED(false);
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
  Serial.println("[API] LED turned OFF");
  logToSupabase("OFF");
}

/** GET /toggle — Toggle LED, exit blink mode */
void handleToggle() {
  blinkMode = false;
  applyLED(!ledState);
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
  Serial.println("[API] LED toggled -> " + String(ledState ? "ON" : "OFF"));
  logToSupabase("TOGGLE");
}

/** GET /status — Return current state (no change) */
void handleStatus() {
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
}

/** GET /blink?interval=500 — Start blink mode */
void handleBlink() {
  if (server.hasArg("interval")) {
    long val = server.arg("interval").toInt();
    if (val > 0) blinkInterval = (unsigned long)val;
  }
  blinkMode = true;
  lastToggleTime = millis();  // reset timer immediately
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
  Serial.println("[API] Blink started, interval=" + String(blinkInterval) + "ms");
  logToSupabase("BLINK");
}

/** GET /stop — Stop blinking, turn LED OFF */
void handleStop() {
  blinkMode = false;
  applyLED(false);
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
  Serial.println("[API] Blink stopped");
  logToSupabase("STOP");
}

/** GET /set-delay?value=200 — Set extra delay between blink toggles */
void handleSetDelay() {
  if (server.hasArg("value")) {
    long val = server.arg("value").toInt();
    if (val >= 0) delayValue = (unsigned long)val;
  }
  setCORSHeaders();
  server.send(200, "application/json", buildStatus());
  Serial.println("[API] Delay set to " + String(delayValue) + "ms");
  logToSupabase("DELAY");
}

/** Catch-all 404 */
void handleNotFound() {
  setCORSHeaders();
  server.send(404, "application/json", "{\"error\":\"Endpoint not found\"}");
}

// ─────────────────────────────────────────────────────
//  SETUP
// ─────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println("\n========================================");
  Serial.println("  GALACTIC LIGHT CONTROL — PRO v1.0");
  Serial.println("========================================");

  // Configure LED pin
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  // Connect to Wi-Fi
  Serial.print("[WiFi] Connecting to: ");
  Serial.println(SSID);
  WiFi.begin(SSID, PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Connected!");
    Serial.print("[WiFi] IP Address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n[WiFi] Connection FAILED. Check credentials.");
  }

  // Register routes
  server.on("/on",        HTTP_GET,     handleOn);
  server.on("/off",       HTTP_GET,     handleOff);
  server.on("/toggle",    HTTP_GET,     handleToggle);
  server.on("/status",    HTTP_GET,     handleStatus);
  server.on("/blink",     HTTP_GET,     handleBlink);
  server.on("/stop",      HTTP_GET,     handleStop);
  server.on("/set-delay", HTTP_GET,     handleSetDelay);

  // CORS preflight for all routes
  server.on("/on",        HTTP_OPTIONS, handleOptions);
  server.on("/off",       HTTP_OPTIONS, handleOptions);
  server.on("/toggle",    HTTP_OPTIONS, handleOptions);
  server.on("/status",    HTTP_OPTIONS, handleOptions);
  server.on("/blink",     HTTP_OPTIONS, handleOptions);
  server.on("/stop",      HTTP_OPTIONS, handleOptions);
  server.on("/set-delay", HTTP_OPTIONS, handleOptions);

  server.onNotFound(handleNotFound);
  server.begin();

  Serial.println("[Server] HTTP server started on port 80");
  Serial.println("----------------------------------------");
  Serial.println("  Dashboard ready — enter IP above");
  Serial.println("========================================\n");
}

// ─────────────────────────────────────────────────────
//  LOOP — Non-blocking blink via millis()
// ─────────────────────────────────────────────────────
void loop() {
  server.handleClient();

  // Non-blocking blink logic
  if (blinkMode) {
    unsigned long now = millis();
    unsigned long period = blinkInterval + delayValue;
    if (period < 1) period = 1;  // safety guard

    if (now - lastToggleTime >= period) {
      lastToggleTime = now;
      applyLED(!ledState);  // toggle
    }
  }
}
