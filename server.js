// Carrega .env apenas em desenvolvimento (em prod as vars vêm do ambiente)
if (process.env.NODE_ENV !== "production") {
  require("dotenv").config();
}

const { app } = require("./src/app");
const { pool } = require("./src/db");

const PORT = Number(process.env.PORT || 3001);

const server = app.listen(PORT, () =>
  console.log(`Servidor rodando na porta ${PORT}`)
);

// ⚠️ CONEXÃO OCIOSA VIVE MAIS QUE A DO PROXY (30/11/2026). O padrão do Node é
// fechar a conexão keep-alive depois de 5 s parada. Atrás do proxy da Railway
// isso abre uma corrida: o proxy reaproveita a conexão no instante em que o
// Node a fecha, e a requisição volta como erro do proxy — sem cabeçalho de
// CORS. No app do técnico (outra origem) isso não aparece como 502: aparece
// como "Failed to fetch", e quase sempre na PRIMEIRA requisição depois de um
// tempo parado. headersTimeout precisa ser maior que o keepAliveTimeout.
server.keepAliveTimeout = 75_000;
server.headersTimeout = 80_000;

// Graceful shutdown — fecha conexões ao receber sinal de encerramento
async function shutdown(signal) {
  console.log(`${signal} recebido. Encerrando servidor...`);
  server.close(async () => {
    await pool.end();
    console.log("Servidor encerrado.");
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
