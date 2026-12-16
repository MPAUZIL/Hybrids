// The prompts themselves live in settings (edit them at /admin). These are the fixed output shapes.

export const QUESTIONS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["to", "theme", "question", "suggestions"],
        properties: {
          to: { type: "string", enum: ["A", "B", "both"] },
          theme: { type: "string" },
          question: { type: "string" },
          suggestions: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

export const HYBRID_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "concept", "image_prompt"],
  properties: {
    title: { type: "string" },
    concept: { type: "string" },
    image_prompt: { type: "string" },
  },
};
