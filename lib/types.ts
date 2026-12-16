export type UserId = "A" | "B";

export interface ObjectInput {
  name: string;
  desc: string;
  /** JPEG data URL, already downscaled in the browser */
  img: string;
}

export interface Question {
  to: UserId | "both";
  theme: string;
  question: string;
  suggestions: string[];
}

export interface Hybrid {
  title: string;
  concept: string;
  image_prompt: string;
}

export type Objects = Record<UserId, ObjectInput>;
