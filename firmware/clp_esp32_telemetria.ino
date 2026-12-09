/*
 * Telemetria General Bombas — CLP ESP32 8 entradas / 8 relés / 2x 4-20 mA
 * (ELETRONICA_SUDESTE, Mercado Livre MLB-5625642373)
 *
 * Substitui o esp32_telemetria.ino (ESP32 montado à mão + SCT-013) nessa placa.
 * O protocolo com o servidor é o mesmo: POST /telemetria com X-Device-Key.
 * Uma placa atende até 2 reservatórios (um por entrada 4-20 mA); cada um
 * manda o seu POST com o seu device_id e a sua chave.
 *
 * Mapa da placa (manual + etiqueta da tampa):
 *   4-20 mA canal 1 = bornes 1+ / 1-  -> GPIO36  (shunt 150 ohm + amp diferencial)
 *   4-20 mA canal 2 = bornes 2+ / 2-  -> GPIO39
 *   IN1..IN8 = GPIO 32, 33, 4, 15, 27, 14, 12, 13   (optoacopladas, 5-36 V)
 *   RL1..RL8 = GPIO 23, 21|16, 22|17, 19, 18, 2, 25, 26
 *     (RL2/RL3 dividem pino com I2C/serial — jumper de solda embaixo da placa)
 *
 * Esta versão SÓ LÊ. Os relés são forçados desligados no boot e nunca
 * acionados: comandar bomba é fase futura (a boia continua sendo o comando).
 *
 * Gravar: Arduino IDE, placa "ESP32 Dev Module", ArduinoJson 6.x.
 * Isso apaga o Tasmota que vem de fábrica — é esperado.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>

// ─── Wi-Fi (preencher na instalação) ──────────────────────────────────────
const char* WIFI_SSID     = "PREENCHER";
const char* WIFI_PASSWORD = "PREENCHER";

// ─── Servidor ─────────────────────────────────────────────────────────────
const char* SERVER_URL = "https://telemetria.generalbombas.com/telemetria";

// ─── Reservatórios ligados nesta placa ────────────────────────────────────
// device_id e device_key vêm do cadastro do reservatório no painel admin.
// pinoBomba: entrada digital ligada ao contato auxiliar do contator
// (-1 = sem leitura de bomba nesse reservatório).
// Evite IN7 (GPIO12) para a bomba: é pino de boot do ESP32.
struct Canal {
  bool        ativo;
  const char* deviceId;
  const char* deviceKey;
  int         pinoSonda;
  int         pinoBomba;
};

Canal canais[] = {
  // ativo  device_id        device_key   sonda  bomba
  {  true,  "PREENCHER_1",   "PREENCHER", 36,    32 },   // 4-20 mA canal 1 + IN1
  {  false, "PREENCHER_2",   "PREENCHER", 39,    33 },   // 4-20 mA canal 2 + IN2
};
const int N_CANAIS = sizeof(canais) / sizeof(canais[0]);

// Entrada optoacoplada: com tensão no borne o pino vai a LOW.
// Se no teste de bancada a bomba aparecer invertida, troque para false.
#define BOMBA_ATIVA_EM_LOW true

// ─── Relés (todos desligados, sempre) ─────────────────────────────────────
// RL2/RL3 ficam de fora: dependendo do jumper, 16/17/21/22 podem ser
// serial do módulo 4G no futuro.
const int PINOS_RELE[] = { 23, 19, 18, 2, 25, 26 };

// ─── Tempos ───────────────────────────────────────────────────────────────
#define INTERVALO_MS        10000UL
#define REINICIA_OFFLINE_MS (15UL * 60UL * 1000UL)  // 15 min sem Wi-Fi -> reboot

unsigned long ultimoEnvio  = 0;
unsigned long offlineDesde = 0;

// ──────────────────────────────────────────────────────────────────────────

void conectarWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Conectando ao WiFi");
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) {
    delay(500);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\nWiFi conectado, IP %s, RSSI %d dBm\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.println("\nFalha no WiFi — tenta de novo no próximo ciclo");
  }
}

void setup() {
  // Relés primeiro: nada pode acionar enquanto o resto inicializa.
  for (int p : PINOS_RELE) {
    pinMode(p, OUTPUT);
    digitalWrite(p, LOW);
  }

  Serial.begin(115200);
  delay(500);
  Serial.println("\n== Telemetria General Bombas — CLP ESP32 ==");

  analogReadResolution(12);
  for (int i = 0; i < N_CANAIS; i++) {
    analogSetPinAttenuation(canais[i].pinoSonda, ADC_11db);  // até ~3,1 V
    if (canais[i].pinoBomba >= 0) pinMode(canais[i].pinoBomba, INPUT_PULLUP);
  }

  conectarWiFi();
}

// 4-20 mA no shunt de 150 ohm -> 0,6 V (vazio) a 3,0 V (cheio) no GPIO.
// Média de 64 amostras; a conversão para metros é feita no servidor
// (adc_zero / adc_por_metro do reservatório).
int lerSonda(int pino) {
  const int amostras = 64;
  long soma = 0;
  for (int i = 0; i < amostras; i++) {
    soma += analogRead(pino);
    delay(5);
  }
  return soma / amostras;
}

// Lê a entrada várias vezes para não pegar um repique do contato.
bool lerBomba(int pino) {
  int ativas = 0;
  for (int i = 0; i < 10; i++) {
    int v = digitalRead(pino);
    if (BOMBA_ATIVA_EM_LOW ? (v == LOW) : (v == HIGH)) ativas++;
    delay(5);
  }
  return ativas >= 6;
}

void enviar(const Canal& c) {
  int  adcRaw  = lerSonda(c.pinoSonda);
  float mv     = analogReadMilliVolts(c.pinoSonda);

  StaticJsonDocument<192> doc;
  doc["device_id"] = c.deviceId;
  doc["adc_raw"]   = adcRaw;

  // Entrada digital: manda bomba_ligada direto (o servidor aceita) —
  // dispensa o limiar_bomba, que era para o sensor de corrente.
  if (c.pinoBomba >= 0) {
    doc["bomba_ligada"] = lerBomba(c.pinoBomba);
  } else {
    doc["bomba_ligada"] = false;
  }

  String body;
  serializeJson(doc, body);
  Serial.printf("[%s] ~%.0f mV  %s\n", c.deviceId, mv, body.c_str());

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", c.deviceKey);
  http.setTimeout(10000);

  int code = http.POST(body);
  if (code > 0) {
    Serial.printf("  HTTP %d %s\n", code, http.getString().c_str());
  } else {
    Serial.printf("  Erro: %s\n", http.errorToString(code).c_str());
  }
  http.end();
}

void loop() {
  unsigned long agora = millis();
  if (agora - ultimoEnvio < INTERVALO_MS) return;
  ultimoEnvio = agora;

  if (WiFi.status() != WL_CONNECTED) {
    if (offlineDesde == 0) offlineDesde = agora;
    Serial.println("WiFi fora — reconectando");
    WiFi.reconnect();
    if (agora - offlineDesde > REINICIA_OFFLINE_MS) {
      Serial.println("Muito tempo sem WiFi — reiniciando");
      ESP.restart();
    }
    return;
  }
  offlineDesde = 0;

  for (int i = 0; i < N_CANAIS; i++) {
    if (canais[i].ativo) enviar(canais[i]);
  }
}
