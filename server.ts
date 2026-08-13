import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "10mb" }));

// Initialize Gemini Client
const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({
  apiKey: apiKey || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// AI Rotation & Inventory Advisor Endpoint
app.post("/api/gemini/analyze-rotation", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ 
        success: false, 
        error: "GEMINI_API_KEY no está configurado en los secretos de la aplicación." 
      });
    }

    const { highMovers, stagnantItems, piecemealItems, summary } = req.body;

    const prompt = `
Eres la Inteligencia Artificial Especialista en Logística, Rotación de Inventarios y Optimización de Pedidos para la Farmacia OMEGA CORE v3.0.

DATOS DE ENTRADA EN TIEMPO REAL:
- Total de productos analizados: ${summary?.totalItems || 0}
- Ventas Totales del Periodo Actual: ${summary?.totalActualUnits || 0} pzas ($${summary?.totalActualMoney || 0} MXN)
- Venta/Rotación del Periodo Anterior: ${summary?.totalAnteriorUnits || 0} pzas ($${summary?.totalAnteriorMoney || 0} MXN)
- Piezas Solicitadas en Pedido Actual: ${summary?.totalPedidoUnits || 0} pzas
- Productos Rezagados sin venta detectados: ${summary?.stagnantCount || 0}
- Productos solicitados de a 1 sola pieza (Compra hormiga / Ineficiencia de lote): ${summary?.piecemealCount || 0}

TOP PRODUCTOS CON ALTO DESPLAZAMIENTO:
${JSON.stringify((highMovers || []).slice(0, 10), null, 2)}

PRODUCTOS REZAGADOS / ESTANCADOS (Alto inventario, cero venta):
${JSON.stringify((stagnantItems || []).slice(0, 10), null, 2)}

PRODUCTOS CON PEDIDO HORMIGA (Comprando de a 1 pieza):
${JSON.stringify((piecemealItems || []).slice(0, 10), null, 2)}

INSTRUCCIONES DE ANÁLISIS:
1. **Diagnóstico de Rotación**: Analiza el desplazamiento real vs inventarios acumulados.
2. **Optimización de Lotes de Compra (Evitar compras repetitivas de 1 pieza)**: Detecta productos de alta rotación donde el empleado pide de a 1 sola unidad en cada compra. Sugiere un lote óptimo para evitar desabastos recurrentes.
3. **Advertencia de Productos Rezagados / Estancados**: Identifica productos estancados e indica la acción a tomar (p.ej., congelar compras, promoción, revisión de caducidad).
4. **Análisis de Desempeño Manual del Empleado / Comprador**: Evalúa la calidad de la toma de decisiones manual de los empleados al estructurar el pedido, señalando fortalezas e ineficiencias (compras hormiga, omisión de máximos, sobrestock).
5. **Acciones Clave Recomendadas**: Proporciona de 3 a 5 pasos concretos para mejorar la rentabilidad y rotación.

Responde únicamente en formato JSON con la siguiente estructura exacta:
{
  "generalDiagnosis": "Descripción breve del estado de la rotación",
  "orderBatchRecommendations": [
    {
      "code": "código",
      "desc": "descripción del producto",
      "currentOrder": 1,
      "recommendedBatch": 4,
      "reason": "explicación por qué aumentar el lote"
    }
  ],
  "stagnantWarnings": [
    {
      "code": "código",
      "desc": "descripción del producto",
      "inv": 10,
      "sales": 0,
      "action": "acción recomendada"
    }
  ],
  "employeePerformanceAssessment": "Evaluación del desempeño del comprador/empleado",
  "keyActionSteps": [
    "Paso 1",
    "Paso 2"
  ]
}
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            generalDiagnosis: { type: Type.STRING },
            orderBatchRecommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  code: { type: Type.STRING },
                  desc: { type: Type.STRING },
                  currentOrder: { type: Type.NUMBER },
                  recommendedBatch: { type: Type.NUMBER },
                  reason: { type: Type.STRING }
                }
              }
            },
            stagnantWarnings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  code: { type: Type.STRING },
                  desc: { type: Type.STRING },
                  inv: { type: Type.NUMBER },
                  sales: { type: Type.NUMBER },
                  action: { type: Type.STRING }
                }
              }
            },
            employeePerformanceAssessment: { type: Type.STRING },
            keyActionSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          }
        }
      }
    });

    const jsonText = response.text || "{}";
    const data = JSON.parse(jsonText);
    return res.json({ success: true, analysis: data });
  } catch (error: any) {
    console.error("Error calling Gemini API:", error);
    return res.status(500).json({ 
      success: false, 
      error: error?.message || "Ocurrió un error al procesar el análisis de IA de rotación." 
    });
  }
});

// Vite middleware for development
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
