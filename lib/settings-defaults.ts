/** Everything the /admin page can change. Safe to import from client and server. */

export type Effort = "default" | "low" | "medium" | "high" | "xhigh" | "max";

export interface Settings {
  ui: {
    titleStart: string;
    titleAccent: string;
    steps: [string, string, string];
    participantLabel: string;
    nameLabel: string;
    namePlaceholder: string;
    objectLabel: string;
    objectPlaceholder: string;
    dropHint: string;
    dropSubhint: string;
    readyLabel: string;
    exploreButton: string;
    newQuestionsButton: string;
    generateButton: string;
    anotherVersionButton: string;
    answerPlaceholder: string;
    loadingQuestions: string;
    loadingConcept: string;
    loadingImage: string;
  };
  shared: {
    /** How each object is described to Claude. Placeholders: {id} {name} {desc} */
    objectTemplate: string;
  };
  questions: {
    model: string;
    effort: Effort;
    count: number;
    system: string;
    /** Placeholders: {count} {nameA} {nameB} */
    userTemplate: string;
  };
  hybrid: {
    model: string;
    effort: Effort;
    system: string;
    /** Placeholders: {transcript} {nameA} {nameB} */
    userTemplate: string;
    /** How each question/answer is written into {transcript}. Placeholders: {n} {to} {question} {answers} */
    transcriptItemTemplate: string;
    noAnswerText: string;
  };
  phaseA: {
    consentText: string;
    acceptButton: string;
    declineButton: string;
    declinedNotice: string;
    nameQuestion: string;
    identityQuestion: string;
    objectIntro: string;
    uploadText: string;
    uploadRightsText: string;
    uploadRightsCheckbox: string;
    noPhotoButton: string;
    backToUploadButton: string;
    galleryText: string;
    searchText: string;
    searchPlaceholder: string;
    confirmText: string;
    confirmButton: string;
    /** Step 10: asks for a short story; Claude suggests three opening words, one per lined row, that the participant continues. */
    storyQuestion: string;
    storyLoading: string;
    storySendButton: string;
    /** Shown while no line is continued yet; sending waits. */
    storyEmpty: string;
    /** Step 11. */
    meaningQuestion: string;
    /** Step 12a: while Gemini creates the studio picture. */
    renderingLoading: string;
    /** Step 12b: while Claude labels the features. */
    featuresLoading: string;
    rerenderButton: string;
    renderFallbackNote: string;
    featuresText: string;
    moveButton: string;
    finalText: string;
    partnerFallback: string;
  };
  /** Texts on the Phase B shared screen (/phase-b). */
  phaseB: {
    idleTitle: string;
    idleText: string;
    workingText: string;
    readyLabel: string;
    b1Title: string;
    b1Text: string;
    moveButton: string;
    b1Confirm: string;
    yesButton: string;
    notYetButton: string;
    b2Title: string;
    /** Paragraphs are separated by an empty line. */
    b2Text: string;
    b2Question: string;
    /** Shown after the last specified Phase B step. */
    afterText: string;
  };
  story: {
    model: string;
    effort: Effort;
    /** Suggests the three opening words (step 10) from the photo, the object name and the participant's cultural identity. */
    system: string;
  };
  /** Step 12a: Gemini turns the participant's photo into a studio picture on black. */
  rendering: {
    model: string;
    /** Placeholder: {object_name} */
    prompt: string;
    aspectRatio: string;
  };
  features: {
    model: string;
    effort: Effort;
    /** First analysis: image + object name + answers → table. */
    system: string;
    /** Corrections from the chat. */
  };
  image: {
    model: string;
    /** Placeholders: {image_prompt} {title} {concept} */
    promptTemplate: string;
    sendPhotos: boolean;
    aspectRatio: string; // "" = model default
  };
}

export const DEFAULT_SETTINGS: Settings = {
  ui: {
    titleStart: "Mediating",
    titleAccent: "Hybrids",
    steps: ["1 · Objects", "2 · Connect", "3 · Hybrid"],
    participantLabel: "Participant",
    nameLabel: "Your name (optional)",
    namePlaceholder: "Name",
    objectLabel: "Your identity object",
    objectPlaceholder:
      "What is the object? Why does it represent who you are? Where does it come from, what does it do, what does it mean to you?",
    dropHint: "Drop, click, or paste a picture",
    dropSubhint: "Ctrl+V pastes into the panel you last touched",
    readyLabel: "I'm ready",
    exploreButton: "Both ready → Explore connections",
    newQuestionsButton: "New questions",
    generateButton: "Generate the hybrid →",
    anotherVersionButton: "Generate another version",
    answerPlaceholder: "Answer…",
    loadingQuestions: "Looking at both objects and thinking of questions…",
    loadingConcept: "Weaving the answers into one concept…",
    loadingImage: "Generating the hybrid image…",
  },
  shared: {
    objectTemplate: "Object of {id} ({name}): {desc}",
  },
  questions: {
    model: "claude-opus-5-5",
    effort: "medium",
    count: 6,
    system: `You facilitate a co-design workshop where two people each bring an "identity object" — a thing that represents who they are — and together imagine one hybrid object that joins them.
Look carefully at both pictures and descriptions. Write questions that help the pair discover how the two objects could connect: shared or clashing materials, forms, functions, gestures of use, memories, cultures, values, places, senses, and what each person would want to keep or give up.
Mix questions addressed to A, to B, and to both. Questions to one person should invite them to engage with the OTHER person's object. Make every question specific to these two objects, short (one sentence), open, and playful. Give 2–4 short answer suggestions per question (a few words each) to spark ideas. Reply in the language the participants wrote in.`,
    userTemplate: 'Write {count} questions. A is "{nameA}", B is "{nameB}".',
  },
  hybrid: {
    model: "claude-opus-5-5",
    effort: "medium",
    system: `You turn a two-person co-design conversation into one hybrid object.
Use both objects and every answer. The hybrid must clearly carry recognizable traits of BOTH objects and reflect what the participants said they want to keep, share, or transform.
Return: a short evocative title; a concept of 3–5 sentences explaining how the hybrid joins the two people's identities (write it in the participants' language); and an image_prompt in English for an image model that will also receive both photos — describe one single physical object, its materials, form, details, and how elements from photo 1 and photo 2 are merged, plus setting, lighting, and a photographic, product-shot style. No text or labels in the image.`,
    userTemplate: "Conversation:\n\n{transcript}",
    transcriptItemTemplate: "Q{n} (to {to}): {question}\n{answers}",
    noAnswerText: "(no answer)",
  },
  phaseA: {
    consentText:
      "Hello, and welcome. We invite you into a conversation with someone from a different world, shaped by another nationality, religion, or culture. Through objects that carry your identities, you will begin to know one another. As you link these objects together, you will shape new artifacts and imagine how communities of the future might give them life. We ask for your permission to process and present your contributions, so others can be inspired by your stories and creations. Your answers and pictures are processed with AI services (Anthropic Claude and Google Gemini) to suggest words to start your story, create a studio picture of your object and describe its features; your name is never sent to them. Shall we begin?",
    acceptButton: "Yes, let's begin",
    declineButton: "No, thank you",
    declinedNotice: "No problem. Nothing was saved. You can start again whenever you like.",
    nameQuestion: "What is your first and last names?",
    identityQuestion: "Please define your cultural identity (for example: nationality, place of birth, religion, other)?",
    objectIntro:
      "Think of an object you care about because it carries an important part of your cultural identity. It might be used in a special ceremony, or simply be part of your everyday life. Please upload a photo of the object. If you don't have a photo, you may browse our object gallery, or search for one on the web.",
    uploadText: "Upload your own picture file by dragging it, or copy and paste it, into the box.",
    uploadRightsText:
      "By uploading a photo, I confirm that I took it myself or otherwise have the right to share it (for example, it is in the public domain or under an open licence), and that it does not infringe anyone else's copyright or privacy. I allow the research team to store and use this photo for the purposes of this study, including processing it with AI services (such as Anthropic Claude and Google Gemini, for example to create a studio picture of the object and describe its features), and using it and the AI-generated pictures in research publications and presentations.",
    uploadRightsCheckbox: "I confirm the statement above",
    noPhotoButton: "I don't have a photo of my own",
    backToUploadButton: "Back to uploading my own photo",
    galleryText: "Choose an image from this gallery of objects that best reflects your cultural identity.",
    searchText: "Search the web for an image of your object.",
    searchPlaceholder: "e.g. tea glass, prayer beads, drum…",
    confirmText: "Confirm your choice by naming your object.",
    confirmButton: "Confirm",
    storyQuestion:
      "Think of a time this object is used. Here are three beginnings to help you remember. Continue one or more of them with your own memory: who, where, when. You can also change the opening words.",
    storyLoading: "Choosing a few words to help you begin…",
    storySendButton: "Send my story",
    storyEmpty: "Please continue at least one of the beginnings with your own memory.",
    meaningQuestion: "Why is it meaningful to you?",
    renderingLoading: "Creating a studio picture of your object…",
    featuresLoading: "Finding its colours, materials, textures and parts…",
    rerenderButton: "Create the picture again",
    renderFallbackNote: "The studio picture couldn’t be created, so your own photo is shown.",
    featuresText:
      "Here are the features of your object. Tap a label to change or delete it, or add a new one and tap the picture where it belongs. When you are happy with the result, press “Move to next stage”.",
    moveButton: "Move to next stage",
    finalText:
      "Thank you! This is the end of the part on your phone. You are now invited to meet {partner}, your creative partner. Together you will sit in front of one shared screen and share one keyboard, to continue the journey side by side.",
    partnerFallback: "your partner",
  },
  phaseB: {
    idleTitle: "Welcome",
    idleText: "Waiting for the next pair.",
    workingText: "Working on the phone…",
    readyLabel: "Ready",
    b1Title: "Meet each other's objects",
    b1Text:
      "Take turns presenting your object to your partner: what it is, how it is used, and why it matters to you. The pictures, labels and stories on the screen can help you.",
    moveButton: "Move to next stage",
    b1Confirm: "Have you both presented your objects?",
    yesButton: "Yes",
    notYetButton: "Not yet",
    b2Title: "Imagine a shared future",
    b2Text:
      "Over long stretches of time, communities shift and remake their relationships. As cultures meet and change, so do the objects we keep and the ways we use them.\n\nNow, imagine your two communities living together in the same shared space in the future.",
    b2Question:
      "How might the two objects you brought from the present influence each other, and transform into the objects of that shared life?",
    afterText: "Thank you! The next stage will start here soon.",
  },
  story: {
    model: "claude-opus-5-5",
    effort: "low",
    system: `You help a workshop participant begin a short story about an object that carries part of their cultural identity.
You receive a photo of the object, its name, and the cultural identity the participant described.
Do not write a story. Choose three short openings that invite the participant to write a sentence from their own memory of one moment when this object is used.
Each opening is one word, two words, or three words in a row, and is the start of a sentence (for example "Every winter," or "My grandmother" or "The smell of"). Let each one point in a different direction: who, where, when.
Make them fit the participant's cultural background and the object's real use in that culture, in plain everyday words. Do not invent names or details that the participant should tell. No underscores, dots or ellipses.
Write in English, unless the cultural identity was written in another language; then write in that language.
Return the three openings.`,
  },
  rendering: {
    model: "", // empty = the Image tab's model, else GEMINI_IMAGE_MODEL from .env.local, else gemini-2.5-flash-image
    prompt: `Task: Studio product/object reconstruction from the uploaded reference image.
Subject: Isolate the single primary object shown in the reference image and reconstruct it as a crisp, high-resolution, museum-grade studio photograph.
Background: Solid pure matte black (#000000), completely seamless, no floor grid, no horizon line, no props, no text, no watermarks.
Framing & Angle: Center the object with generous, consistent padding on all sides. Normalize the viewpoint to a clean three-quarter hero angle (or level orthographic-like elevation if the object is flat), preserving true proportions and silhouette.
Lighting: Controlled softbox studio lighting with subtle rim highlights to separate dark edges from the pure black background; minimal, soft contact shadow directly beneath the object.
Fidelity vs. Enhancement: Preserve the exact identity, material class, color palette, markings, and functional parts of the object in the reference. Restore clarity by removing compression artifacts, motion blur, and background spill. Do NOT invent brand logos, readable serial text, or structural parts that contradict the reference.
The participant calls the object: {object_name}`,
    aspectRatio: "1:1",
  },
  features: {
    model: "claude-opus-5-5",
    effort: "medium",
    system: `You look at a studio picture of an object that a workshop participant chose to represent their cultural identity, and name its physical features for labels that point at the picture.
Return four lists:
- parts: the object's main physical parts (2–4), e.g. "handle", "lid", "fringe".
- materials: what it is made of (1–3), e.g. "brass", "wool", "glass".
- colours: its main colours (2–3), each with a hex code sampled from the picture.
- textures: surface textures (1–2), e.g. "embroidered", "smooth", "woven".
At most 12 features in all. Labels are very short: one to three words, lowercase, in English unless the participant wrote in another language.
For every feature give one point (x, y) in pixel coordinates of the picture (its size is given with the request; 0, 0 = top-left) that lies ON the object, exactly where that feature is clearly visible. Spread the points so they don't sit on top of each other.
Use the object's name and what the participant told about it only to understand what the object is; describe what is physically visible.`,
  },
  image: {
    model: "", // empty = GEMINI_IMAGE_MODEL from .env.local, else gemini-2.5-flash-image
    promptTemplate:
      "Create one photorealistic image of a single hybrid object that merges the object in the first photo with the object in the second photo.\n\n{image_prompt}",
    sendPhotos: true,
    aspectRatio: "",
  },
};

/** Deep-merges saved values over defaults so new fields always have a value. */
export function mergeSettings(saved: unknown): Settings {
  const merge = (def: unknown, val: unknown): unknown => {
    if (Array.isArray(def)) return Array.isArray(val) && val.length === def.length ? val : def;
    if (def && typeof def === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(def)) out[k] = merge((def as never)[k], (val as never)?.[k]);
      return out;
    }
    return typeof val === typeof def ? val : def;
  };
  return merge(DEFAULT_SETTINGS, saved) as Settings;
}

/** Replaces {placeholders}; unknown ones are left as they are. */
export function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));
}
