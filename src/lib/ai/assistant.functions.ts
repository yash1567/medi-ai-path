import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { GeminiAssistantErrorCode } from "./assistant.server";

const FloorIdSchema = z.enum(["B1", "G", "1", "2", "3"]);

const HospitalStatusItemSchema = z.object({
  id: z.string(),
  facilityKey: z.string().optional(),
  category: z.enum(["lift", "corridor", "facility", "closure"]),
  title: z.string(),
  status: z.enum(["operational", "busy", "maintenance", "closed"]),
  detail: z.string(),
});

export const AskAssistantInputSchema = z.object({
  question: z.string().trim().min(1, "Please enter a question.").max(600, "Question is too long."),
  context: z.object({
    currentLocation: z.object({
      location: z.string(),
      floor: z.string(),
      floorId: FloorIdSchema,
      anchorId: z.string(),
    }),
    hasVerifiedLocation: z.boolean(),
    wheelchair: z.boolean(),
    routePreferences: z.object({
      preferLifts: z.boolean(),
      preferRamps: z.boolean(),
      avoidStairs: z.boolean(),
    }),
    facilityStatus: z.array(HospitalStatusItemSchema),
  }),
});

export type AskAssistantInput = z.infer<typeof AskAssistantInputSchema>;

export interface AskAssistantResponse {
  ok: boolean;
  source: "gemini" | "fallback_required";
  text?: string;
  model?: string;
  reasons?: string[];
  errorCode?: GeminiAssistantErrorCode;
  errorMessage?: string;
  httpStatus?: number;
}

/**
 * TanStack Start server function bridging the chat UI to Gemini on the server.
 * Dynamically imports `assistant.server.ts` inside the handler so server credentials
 * and `@google/genai` are never bundled into browser assets.
 */
export const askHospitalAssistantFn = createServerFn({ method: "POST" })
  .validator(AskAssistantInputSchema)
  .handler(async ({ data }): Promise<AskAssistantResponse> => {
    const isDev = typeof process !== "undefined" && process.env?.["NODE_ENV"] !== "production";
    if (isDev) {
      console.info("[MediNav AI][ServerFn] askHospitalAssistantFn invoked");
    }

    const { askGeminiHospitalAssistant } = await import("./assistant.server");
    const result = await askGeminiHospitalAssistant({
      question: data.question,
      context: {
        ...data.context,
        facilityStatus: data.context.facilityStatus.map(
          ({ facilityKey, ...rest }) => ({
            ...rest,
            ...(facilityKey !== undefined ? { facilityKey } : {}),
          }),
        ),
      },
    });

    if (result.ok) {
      if (isDev) {
        console.info("[MediNav AI][ServerFn] Final response source: gemini", {
          model: result.model,
          httpStatus: 200,
        });
      }
      return {
        ok: true,
        source: "gemini",
        text: result.text,
        model: result.model,
        reasons: result.reasons,
        httpStatus: 200,
      };
    }

    if (isDev) {
      console.warn("[MediNav AI][ServerFn] Fallback activated — final response source: fallback", {
        model: result.model,
        httpStatus: result.httpStatus ?? "none",
        errorCode: result.errorCode,
      });
    }

    return {
      ok: false,
      source: "fallback_required",
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
      ...(result.httpStatus !== undefined ? { httpStatus: result.httpStatus } : {}),
      ...(result.model ? { model: result.model } : {}),
    };
  });
