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
#include <HTTPClient.h>
#include <ArduinoJson.h> // Need to install this in Arduino IDE

// ── Wi-Fi Credentials ────────────────────────────────
const char* SSID     = "505";
const char* PASSWORD = "00specter9";

// ── Supabase Credentials ─────────────────────────────
const char* SUPABASE_URL = "https://soqykzldzbrgroubdcnu.supabase.co";
const char* SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvcXlremxkemJyZ3JvdWJkY251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ4NzQ4MTQsImV4cCI6MjA5MDQ1MDgxNH0.c5xvruvCAnLQxe_dGj7MklyZ8m9oS59GuY55ENGqYFk";

// ── Hardware ─────────────────────────────────────────
const int LED_PIN      = 2;     // Built-in LED on most ESP32 boards
const bool LED_INVERT  = false; // Set to true if LED turns ON when pin is LOW (Active Low)

// ── Polling ──────────────────────────────────────────
unsigned long lastPollTime = 0;
const unsigned long POLL_INTERVAL = 2000; // ms between cloud checks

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
  // Apply inversion logic if necessary
  bool physicalState = LED_INVERT ? !state : state;
  digitalWrite(LED_PIN, physicalState ? HIGH : LOW);
}

/** Log action to Supabase (Mission Log) */
void logToSupabase(String action) {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(String(SUPABASE_URL) + "/rest/v1/light_logs");
    http.addHeader("apikey", SUPABASE_KEY);
    http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);
    http.addHeader("Content-Type", "application/json");

    String json = "{\"action\":\"" + action + "\",";
    json += "\"state\":\"" + String(ledState ? "ON" : "OFF") + "\",";
    json += "\"interval\":" + (blinkMode ? String(blinkInterval) : "null") + ",";
    json += "\"delay\":" + String(delayValue) + "}";

    http.POST(json);
    http.end();
  }
}

/** 
 * Fetch target state from Supabase Cloud
 */
void syncWithSupabase() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  // Fetch id=1 from control_state
  String url = String(SUPABASE_URL) + "/rest/v1/control_state?id=eq.1&select=state,interval,delay";
  http.begin(url);
  http.addHeader("apikey", SUPABASE_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);

  int httpCode = http.GET();
  if (httpCode == 200) {
    String payload = http.getString();
    
    // Parse JSON array [ { ... } ]
    DynamicJsonDocument doc(512);
    deserializeJson(doc, payload);
    
    if (doc.size() > 0) {
      String targetState = doc[0]["state"];
      long targetInterval = doc[0]["interval"];
      long targetDelay = doc[0]["delay"];

      // Update local timing values
      if (targetInterval > 0) blinkInterval = targetInterval;
      delayValue = targetDelay;

      // Handle State Changes
      if (targetState == "ON") {
        if (blinkMode || !ledState) {
          blinkMode = false;
          applyLED(true);
          Serial.println("[Cloud] State -> ON");
        }
      } 
      else if (targetState == "OFF" || targetState == "STOP") {
        if (blinkMode || ledState) {
          blinkMode = false;
          applyLED(false);
          Serial.println("[Cloud] State -> OFF");
        }
      }
      else if (targetState == "BLINK") {
        if (!blinkMode) {
          blinkMode = true;
          lastToggleTime = millis();
          Serial.println("[Cloud] State -> BLINK");
        }
      }
    }
  }
  http.end();
}

// Removed local WebServer routes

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
  
  // Power-On Self-Test (POST): Flash 3 times
  Serial.println("[System] Running LED self-test...");
  for (int i = 0; i < 3; i++) {
    applyLED(true);  delay(100);
    applyLED(false); delay(100);
  }
  Serial.println("[System] Self-test complete.");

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

  Serial.println("[Cloud] Initialized — Listening to Supabase...");
  Serial.println("----------------------------------------");
  Serial.println("  Cloud Link ready — using database relay");
  Serial.println("========================================\n");
}

// ─────────────────────────────────────────────────────
//  LOOP — Non-blocking blink via millis()
// ─────────────────────────────────────────────────────
void loop() {
  // 1. Sync with Cloud State (Poll)
  unsigned long now = millis();
  if (now - lastPollTime >= POLL_INTERVAL) {
    lastPollTime = now;
    syncWithSupabase();
  }

  // 2. Local Blink Logic (Immediate)
  if (blinkMode) {
    unsigned long period = blinkInterval + delayValue;
    if (period < 1) period = 1;

    if (now - lastToggleTime >= period) {
      lastToggleTime = now;
      applyLED(!ledState);
    }
  }
}
