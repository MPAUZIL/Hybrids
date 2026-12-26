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
  /** Shared by all hybrid mechanisms (Phase B). */
  mechanisms: {
    /** Gemini: isolate the object from its photo on a flat key colour. Placeholder: {name} */
    isolatePrompt: string;
    emptyText: string;
    loadingPlan: string;
    loadingImage: string;
    chooseText: string;
    chooseButton: string;
    generateButton: string;
    saveButton: string;
    savedText: string;
    menuTitle: string;
    comingSoon: string;
    nameLabel: string;
    saveConfirmButton: string;
  };
  clash: {
    name: string;
    /** Background for Claude only; not shown to participants. */
    inspiration: string;
    /** The instruction on the button in the middle, before starting. */
    instruction: string;
    principle: string;
    /** One rule per line. */
    rules: string;
    model: string;
    effort: Effort;
    /** Claude: analyse both objects and propose 4 alternatives. Placeholders: {name} {inspiration} {principle} {rules} {actions} */
    system: string;
    /** Placeholders: {nameA} {nameB} */
    userTemplate: string;
    /**
     * Gemini: the image of one version. Placeholders: {baseName} {donorName} {feature} {place} {action}
     * {scale} {contrast} {finish} {func} {order} {idea} {previous}
     */
    imageTemplate: string;
    /** Added as {previous} when the current version's image is sent as photo 3. Placeholder: {changes} */
    previousText: string;
  };
  selfOrganization: {
    name: string;
    /** The instruction on the button in the middle, before starting. */
    instruction: string;
    principle: string;
    emptyText: string;
    loadingText: string;
    clickHint: string;
    /** Turns the arrangement in the box into one object (Gemini). */
    objectButton: string;
    objectLoadingText: string;
    keepButton: string;
    againButton: string;
    backButton: string;
    model: string;
    effort: Effort;
    /** Claude: split one object into components. Placeholder: {name} */
    decomposeSystem: string;
    /** Gemini: draw one component alone on a key colour. Placeholders: {objectName} {component} {look} */
    componentPrompt: string;
    /**
     * Gemini: turn the arrangement into one object. Sent with the arrangement, then both objects.
     * Placeholders: {nameA} {nameB} {form}
     */
    objectPrompt: string;
    /**
     * Added when the scale moves on an object they see: the fourth image is that object.
     * Placeholders: {from} (where it was) {step} (a step / a big step) {direction}
     */
    shiftText: string;
    /** Label of the scale over the object. */
    scaleLabel: string;
    /** Inserted as {form}, one per stop of the scale, sculptural → functional. */
    formSculptural: string;
    formLeaningSculptural: string;
    formBetween: string;
    formLeaningFunctional: string;
    formFunctional: string;
  };
  split: {
    name: string;
    /** The instruction on the button in the middle, before starting. */
    instruction: string;
    principle: string;
    /** One rule per line (not shown on the screen). */
    rules: string;
    emptyText: string;
    clickHint: string;
    captureButton: string;
    loadingLines: string;
    /** Gemini: the abstracted version of one object, a black line drawing. Placeholder: {name} */
    linePrompt: string;
    /** Turns the strips into one object (Gemini). */
    objectButton: string;
    objectLoadingText: string;
    keepButton: string;
    againButton: string;
    backButton: string;
    /**
     * Gemini: the strips become one object. Sent with the strips, then both objects (original photos).
     * Placeholders: {nameA} {nameB} {strips} {removed} {cuts} {form} {output}
     */
    objectPrompt: string;
    /** Inserted as {removed} when strips were taken out. Placeholder: {count} */
    removedText: string;
    /** Inserted as {cuts}, one per stop of the scale, visible seams → blended into one. */
    cutsSeams: string;
    cutsLeaningSeams: string;
    cutsBetween: string;
    cutsLeaningBlended: string;
    cutsBlended: string;
    /** Inserted as {output}: a photo of a real object, or a line drawing like the book's. */
    outputPhoto: string;
    outputLine: string;
    /**
     * Added when the scale moves on an object they see: the fourth image is that object.
     * Placeholders: {from} (where it was) {step} (a step / a big step) {direction}
     */
    shiftText: string;
    /** Label of the scale over the object. */
    scaleLabel: string;
    /** Inserted as {form}, one per stop of the scale, sculptural → functional. */
    formSculptural: string;
    formLeaningSculptural: string;
    formBetween: string;
    formLeaningFunctional: string;
    formFunctional: string;
  };
  symbolicTransfer: {
    name: string;
    /** Background for Claude only; not shown to participants. */
    inspiration: string;
    /** The instruction on the button in the middle, before starting. */
    instruction: string;
    principle: string;
    /** One rule per line (sent to Claude, not shown on the screen). */
    rules: string;
    loadingText: string;
    /** In the middle, before the first version. */
    chooseText: string;
    /** Shown while not every object has a feature chosen. */
    needText: string;
    loadingImage: string;
    functionLabel: string;
    symbolicLabel: string;
    aestheticLabel: string;
    scaleLabel: string;
    model: string;
    effort: Effort;
    /** Claude: features of both objects. Placeholders: {name} {inspiration} {principle} {rules} */
    system: string;
    /** Placeholders: {nameA} {nameB} */
    userTemplate: string;
    /**
     * Gemini: one version. Sent with image 1 = object A, image 2 = object B, then the inspiration
     * pictures (when on), then the current version. Placeholders: {neutral} {nameA}
     * {nameB} {fromA} {fromB} {ceramic} {form} {references} {previous}
     */
    imagePrompt: string;
    /** Inserted as {fromA} / {fromB} when nothing was taken from that object. */
    nothingText: string;
    /** Send a few pictures from mechanisms/Yantra di Terracotta to Gemini, as a reference for the spirit. */
    sendInspiration: boolean;
    /** Inserted as {references} when the inspiration pictures are sent. Placeholder: {images} */
    referencesText: string;
    /** Inserted as {previous} when the current version is sent as the last image. Placeholder: {changes} */
    previousText: string;
    /** Inserted as {neutral}, one per neutral object. */
    neutralVase: string;
    neutralBowl: string;
    neutralCandlesticks: string;
    /** Inserted as {ceramic}, one per choice. */
    ceramicWhite: string;
    ceramicTerracotta: string;
    ceramicRed: string;
    ceramicBlue: string;
    ceramicBlack: string;
    /** Inserted as {form}, one per stop of the scale, sculptural → functional. */
    formSculptural: string;
    formLeaningSculptural: string;
    formBetween: string;
    formLeaningFunctional: string;
    formFunctional: string;
  };
  negotiation: {
    name: string;
    /** The instruction on the button in the middle, before starting. */
    instruction: string;
    principle: string;
    /** One rule per line (sent to Claude, not shown on the screen). */
    rules: string;
    loadingText: string;
    /** In the middle, before the first version. */
    chooseText: string;
    loadingImage: string;
    /** Every slider back to the middle. */
    resetAllButton: string;
    addPlaceholder: string;
    addButton: string;
    addingText: string;
    /** Shown while one adjustment is waiting to be generated. */
    oneChangeText: string;
    /** After the first version, only one quality may change before the next version. */
    oneChange: boolean;
    model: string;
    effort: Effort;
    /** Claude: the method, shared by both requests. Placeholders: {name} {principle} {rules} {axes} */
    system: string;
    /** Where both objects stand on the fixed qualities. Placeholders: {nameA} {nameB} */
    userTemplate: string;
    /** A quality the participants add. Placeholders: {quality} {nameA} {nameB} */
    axisTemplate: string;
    /** Gemini: one version. Image 1 = object A, image 2 = object B, then the current version. Placeholders: {nameA} {nameB} {balance} {previous} */
    imagePrompt: string;
    /** One per slider stop, from all B to all A. Placeholders: {nameA} {nameB} {poleA} {poleB} */
    balance0: string;
    balance1: string;
    balance2: string;
    balance3: string;
    balance4: string;
    /** Inserted as {previous} when the current version is sent as the last image. Placeholder: {changes} */
    previousText: string;
  };
  /** Method 6: Plus and Minus. */
  plusMinus: {
    name: string;
    /** The instruction on the button in the middle, before starting. */
    instruction: string;
    principle: string;
    loadingText: string;
    /** Shown in the middle while the pile is empty. */
    emptyText: string;
    clickHint: string;
    needText: string;
    /** Shown when the pile holds as many sheets as it can. */
    fullText: string;
    clearButton: string;
    /** Takes the place of clearButton right after clearing. */
    restoreButton: string;
    objectButton: string;
    objectLoadingText: string;
    keepButton: string;
    againButton: string;
    backButton: string;
    scaleLabel: string;
    /** Asked before a functional object is made. */
    useQuestion: string;
    usesLoading: string;
    usePlaceholder: string;
    useOwnButton: string;
    /** Leaves the use to Gemini. */
    surpriseButton: string;
    /** How opaque a part is on its sheet, in % (100 = not see-through). */
    opacity: number;
    model: string;
    effort: Effort;
    /** Claude: find 3–5 parts of one object. Placeholder: {name} */
    partsSystem: string;
    /** Claude: suggest three uses for the pile. Placeholders: {nameA} {nameB} */
    usesSystem: string;
    /** Added to the two functional texts when the pair chose a use. Placeholder: {use} */
    useText: string;
    /** Gemini: draw one part flat on a key colour. Placeholders: {objectName} {part} {look} */
    partPrompt: string;
    /** Gemini: the pile becomes one object. Sent with the pile, then each part in it. Placeholders: {nameA} {nameB} {layers} {counts} {form} */
    objectPrompt: string;
    formSculptural: string;
    formLeaningSculptural: string;
    formBetween: string;
    formLeaningFunctional: string;
    formFunctional: string;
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
  mechanisms: {
    isolatePrompt: `Isolate the {name} from this photo as a single standalone object. Show ONLY the {name}, complete and whole, centred, and nothing else (no person, no hands, no face, no props). Keep its real shape, colours, materials and pattern faithful to the photo; complete hidden parts plausibly.
Place it on a perfectly flat, uniform chroma-green background (#00FF00) with no shadow, no gradient and no floor. If the object itself is green, use a flat magenta background (#FF00FF) instead.
Product photo, even soft light, sharp edges.`,
    emptyText: "Your hybrid will appear here.",
    loadingPlan: "Studying both objects and planning four hybrids…",
    loadingImage: "Building the hybrid…",
    chooseText: "Four ways to join your objects. Choose the one you prefer.",
    chooseButton: "Choose this one",
    generateButton: "Generate with these settings",
    saveButton: "Save this hybrid",
    savedText: "Saved. Choose another method from the menu, or keep playing.",
    menuTitle: "Methods",
    comingSoon: "Coming soon",
    nameLabel: "Name your hybrid",
    saveConfirmButton: "Save",
  },
  clash: {
    name: "Clash",
    instruction: "Bring differences together",
    inspiration:
      "Andrea Branzi's Animali Domestici: a furniture collection that combines industrially manufactured components with natural, irregular tree branches and wooden elements. The contrasting materials and forms coexist within functional objects, preserving their distinct identities rather than merging into a uniform aesthetic.",
    principle:
      "Heterogeneous elements can be integrated into a functional whole while preserving their distinct material, formal, and symbolic identities.",
    rules: `Select one identity object as your base. You can use the object as a whole, or pick a central element of it.
Identify a distinctive feature or component from the second identity object.
Introduce this feature into the base object by one of these actions: adding, overlaying, or replacing an existing component.
Preserve the core structural logic of the base object while introducing a contrasting visual, material, or symbolic quality.`,
    model: "claude-opus-5-5",
    effort: "medium",
    system: `You design hybrid objects for a co-design workshop, following one design mechanism.

Mechanism: {name}
Inspiration: {inspiration}
Design principle: {principle}
Rules:
{rules}

You receive two identity objects, A and B, each as a cutout photo with its name.

1. Analyse each object:
- parts: 4–6 structural components of the object, where something could be added, overlaid or replaced when it is the base (e.g. "base", "candle cups", "central shaft"). Include "the whole object" as the last part.
- features: 4–6 distinctive features or components that could be transplanted into the other object: an element, a material, a pattern, a gesture (e.g. "black agal cord", "red-white checkered weave", "filigree spirals").
Labels: short, lowercase, 1–4 words.

2. Propose 4 clearly different hybrid alternatives that follow the rules. Across the four: use both A and B as the base at least once, use each action ({actions}) at least once, and vary the connection place. In every alternative the base keeps its core structural logic and stays recognisable, while the foreign feature keeps its own material, form and symbolic identity: contrast and coexistence, not blending.

For each alternative return:
- title: 2–4 evocative words
- description: 2 short sentences for the participants: what was taken from which object, and how it joins the base
- base: "A" or "B"
- feature: exactly one of the OTHER object's features
- place: exactly one of the base's parts
- action: 0 = add, 1 = overlay, 2 = replace
- scale, contrast, finish, func, order: 0–4 each (scale: detail → dominant; contrast: adapted → clash; finish: raw → industrial; func: sculptural → fully usable; order: symmetric → organic)
- idea: 2–3 sentences in English for an image model describing the single resulting physical object: what it looks like and exactly how the feature sits on the base.`,
    userTemplate: 'A is "{nameA}". B is "{nameB}". Analyse both and propose 4 alternatives.',
    imageTemplate: `Create one photorealistic studio photograph of a single hybrid object made from the objects in the reference photos.
Design principle: two heterogeneous elements coexist in one functional object, each keeping its own material, form and identity. Contrast, not blending.

Base object (photo 1): {baseName}. Keep its overall structure, proportions and structural logic recognisable.
Feature taken from photo 2 ({donorName}): {feature}.
Connection place on the base: {place}.
Action: {action}
Scale: {scale}
Contrast: {contrast}
Finish: {finish}
Function: {func}
Arrangement: {order}

Design idea (where it differs from the settings above, follow the settings): {idea}
{previous}
Show the whole object, centred, on a plain light-grey seamless studio background, soft even light. No people, no hands, no text.`,
    previousText:
      "Photo 3 is the current version of this hybrid. The participants changed these settings: {changes}. Make these changes clearly and visibly in the new image (the change must be obvious when the two images are compared), and keep everything else as in photo 3.",
  },
  selfOrganization: {
    name: "Self-Organization",
    instruction: "Change the balance of things",
    principle:
      "Generate hybrids through the interaction of components within a predefined system, allowing chance to influence the outcome.",
    emptyText: "The components of both objects will move here.",
    loadingText: "Breaking both objects into components…",
    clickHint: "Click the space to let chance rearrange the components",
    objectButton: "Make it an object",
    objectLoadingText: "Turning the arrangement into one object…",
    keepButton: "Keep this one",
    againButton: "Again",
    backButton: "Back to the box",
    model: "claude-opus-5-5",
    effort: "medium",
    decomposeSystem: `You decompose an identity object into components for a co-design game. The components of two objects are dropped together into a shared frame, where they move, collide and pile up by chance, forming new hybrid configurations.

Look at the cutout photo of the object "{name}". Return 4–5 components that together carry the object's identity: structural elements, ornaments, pattern units, pieces of its material. Each component is ONE physical piece that could be cut out and held, for example for a keffiyeh "black agal cord ring", "red-white checkered square", "fringe tassel"; for a Chanukah lamp "filigree panel", "ball finial", "oil cup", "base bar".

For each component return:
- name: 1–4 words, lowercase
- look: one English sentence describing exactly what the isolated piece looks like (shape, material, colour, pattern), as seen in the photo
- count: how many copies go into the frame, 1–10 (small repeated units more, large unique parts 1–2)
- size: the piece's longest side relative to the whole object, between 0.1 and 1`,
    componentPrompt: `From the {objectName} in this photo, show ONLY this one component, alone and complete: {component}. {look}
Nothing else: no other parts of the object, no person, no hands. Keep its real colours, material and pattern faithful to the photo.
Centred, filling most of the frame, on a perfectly flat, uniform chroma-green background (#00FF00) with no shadow, no gradient and no floor. If the component itself is green, use a flat magenta background (#FF00FF) instead.
Product photo, even soft light, sharp edges.`,
    objectPrompt: `The first image is an arrangement of parts that fell together by chance. The parts come from two identity objects: the {nameA} (second image) and the {nameB} (third image).
Turn this arrangement into ONE single, new, physical object that could really be made. It is not a flat layout: imagine it as a three-dimensional object.
- Every part is attached to the object with real joints, seams, bindings, welds or fittings. Nothing lies loose, scattered or floating around it: the picture shows exactly one connected object and nothing else.
- Let the overall composition, silhouette, direction and balance of the arrangement shape the object. You may use fewer copies of a part than in the arrangement, but use every kind of part, recognisable in its material, colour and pattern.
{form}
Show the whole object alone and complete, centred, on a plain light grey studio background with a soft shadow under it, even light, product photograph. No text, no people, no hands.`,
    shiftText:
      "The fourth image is the object made from this arrangement a moment ago, which was {from}. Start from that object and take {step} {direction}. Keep its parts and materials recognisable, but change its form, structure and purpose clearly: the difference from the fourth image must be obvious at first sight.",
    scaleLabel: "More sculptural · more functional",
    formSculptural:
      "It is a sculpture: an expressive, autonomous form with no practical use. Keep the free angles and the tension of the arrangement; the joints may be bold and visible.",
    formLeaningSculptural:
      "It is mostly a sculpture, with only a hint of a possible use: something could rest on it, hang from it or be held by it.",
    formBetween:
      "It sits between sculpture and use: an object with a clear possible function that still reads first as an expressive form.",
    formLeaningFunctional:
      "It is mostly a usable object, for example a lamp, a vessel, a stand, a seat, a holder or a tool, whose form comes from the arrangement. Straighten and reorganise the parts only as much as needed for it to work.",
    formFunctional:
      "It is a fully functional everyday object that someone would use at home. Decide what it is from the parts and the arrangement, and reorganise the parts as needed so it clearly works, keeping every kind of part recognisable.",
  },
  split: {
    name: "Split",
    instruction: "Flip and combine",
    principle: "Create a new identity object by combining selected features from two distinct objects.",
    rules: `Select two identity objects.
Exchange, and combine selected features from both objects.
Assemble these features into a new configuration, allowing elements of both original identities to remain recognizable.`,
    emptyText: "The components of both objects will move here.",
    clickHint: "Click a strip to flip it · drag it sideways, or up and down to change the order",
    captureButton: "Capture this combination",
    loadingLines: "Drawing both objects as lines…",
    linePrompt: `Redraw the {name} in this photo as a minimal line drawing, in the manner of Andrea Branzi's "little men book" illustrations: a few bold, smooth, continuous black lines of one even thickness, like a thick felt-tip marker, on pure white.
Only outlines and the few lines that make the object recognisable. Simplify its pattern and ornament into a handful of simple strokes; leave out texture and small detail.
No colour, no grey, no fills, no shading, no hatching, no shadow, no text. Pure black (#000000) on pure white (#FFFFFF).
Show the whole object, upright and centred, filling most of the square, in the same position and proportions as in the photo.`,
    objectButton: "Make it an object",
    objectLoadingText: "Turning the strips into one object…",
    keepButton: "Keep this one",
    againButton: "Again",
    backButton: "Back to the strips",
    objectPrompt: `The first image is a collage made of horizontal strips. Two identity objects, the {nameA} (second image) and the {nameB} (third image), were drawn on the same square, the square was cut into strips, and each strip was flipped to show one object or the other, pushed sideways, or moved to another place in the order. From top to bottom the strips are: {strips}.{removed}
Turn this collage into ONE single, new, physical object that could really be made: a three-dimensional object, not a flat picture of strips.
- Keep the composition of the collage: its outline, its proportions, the order of the bands from top to bottom, and where bands stick out to the left or the right.
- Every band keeps the features of the object it comes from, recognisable, as in the second and third images.
- A band pushed sideways becomes a part that projects, cantilevers or is offset in the object.
- Both identities must remain recognisable in the new object.
{cuts}
{form}
{output}`,
    removedText: " {count} strip(s) were taken out, so the remaining strips closed up: where something is missing, the object may have a gap, a narrowing or a missing part.",
    cutsSeams:
      "The cuts stay visible: the object is clearly built from horizontal layers, with real seams, joints or steps between the bands, as if assembled from slices of the two objects.",
    cutsLeaningSeams: "The bands read as layers of one object, joined by visible but neat seams.",
    cutsBetween: "The bands flow into each other, but the horizontal layering can still be read.",
    cutsLeaningBlended: "The bands mostly merge into one continuous form; the layers are only hinted at.",
    cutsBlended:
      "The bands are blended into one seamless, continuous object; there are no visible cuts, only the mixture of the two identities.",
    outputPhoto:
      "Take the real materials, colours and patterns from the second and third images (photos), even where the collage is drawn as lines. Show the whole object alone and complete, centred, on a plain light grey studio background with a soft shadow under it, even light, product photograph. No text, no people, no hands.",
    outputLine:
      "IMPORTANT, this overrides what is said above about materials and colours: draw the new object as a minimal line drawing in the manner of Andrea Branzi's little men book, like the first image. A few bold, smooth, continuous black lines of one even thickness, like a thick felt-tip marker, on pure white. Each band's identity is carried only by its outline and a handful of simple strokes (for a pattern, two or three marks, never the whole pattern). No colour at all (no red, no silver), no grey, no fills, no shading, no hatching, no text. Pure black on pure white, centred, filling most of the square.",
    shiftText:
      "The fourth image is the object made from these strips a moment ago, which was {from}. Start from that object and take {step} {direction}. Keep its bands and the features of both identities recognisable, but change its form, structure and purpose clearly: the difference from the fourth image must be obvious at first sight.",
    scaleLabel: "More sculptural · more functional",
    formSculptural:
      "It is a sculpture: an expressive, autonomous form with no practical use. Keep the tension of the layers and of the bands pushed out to the sides.",
    formLeaningSculptural:
      "It is mostly a sculpture, with only a hint of a possible use: something could rest on it, hang from it or be held by it.",
    formBetween:
      "It sits between sculpture and use: an object with a clear possible function that still reads first as an expressive form.",
    formLeaningFunctional:
      "It is mostly a usable object, for example a lamp, a vessel, a stand, a shelf, a seat or a holder, whose form comes from the layers. Straighten and reorganise the bands only as much as needed for it to work.",
    formFunctional:
      "It is a fully functional everyday object that someone would use at home. Decide what it is from the bands and their arrangement, and reorganise them as needed so it clearly works, keeping both identities recognisable.",
  },
  symbolicTransfer: {
    name: "Symbolic Transfer",
    instruction: "Transfer what it means",
    inspiration: `Ettore Sottsass, Yantra di Terracotta (1969). With these works Sottsass aimed to transcend the rationalist philosophy of the Bauhaus, which conceived of design solely in terms of its purpose and failed to consider the needs of the human psyche and mind, through a new language and objects increasingly autonomous from the functions they were meant to perform. He looked for "coherent forms, colors, and techniques to create a modern and new space", because "if there was a point in making objects, it was that they helped people live": objects had to be "Bayer pills for headaches". Sottsass gave the designer a "therapeutic" role and his objects a magical, thaumaturgical dimension; his ceramics often take the form of totems, archetypal and archaic images that evoke ritual artifacts he met on his travels.
The Yantra series takes its name from Indian religious tradition, in which each yantra (diagram, or mystical amulet) is unique and tied to a specific power or ritual. The series has 32 vases, bowls and ashtrays: oversized objects that transcend functional and "artistic" use and serve as symbolic objects. "In a room (as empty as possible), no more than one of these terracotta Yantras should be used. Otherwise, concentration dissolves and the Yantra becomes just another object in the room."`,
    principle:
      "Create hybrids by transferring the symbolic, spiritual, or cultural meaning of one object into another everyday object from a different cultural context.",
    rules: `Select two identity objects from different cultural contexts.
Identify in one object a symbolic, spiritual, or ritual meaning that can be translated into another object.
Choose a second, everyday object to receive and embody this meaning in a new form.
Explore how the symbolic qualities of the first object can be reinterpreted through the function, form, or presence of the second object.
Materialize the hybrid as a neutral ceramic object, allowing the transferred meaning to emerge through the new combination rather than through the original materials.
Develop an everyday object that carries a renewed symbolic or spiritual presence, while remaining open to interpretation.`,
    loadingText: "Looking for what each object means…",
    chooseText: "Choose what to take from each object, then the object below.",
    needText: "Take at least one feature from each object.",
    loadingImage: "Firing the ceramic…",
    functionLabel: "Used for",
    symbolicLabel: "Symbolic",
    aestheticLabel: "Aesthetic",
    scaleLabel: "Sculptural · functional",
    model: "claude-opus-5-5",
    effort: "medium",
    system: `You help participants of a co-design workshop create hybrid objects, following one design method.

Method: {name}
Background: {inspiration}
Design principle: {principle}
Rules:
{rules}

You receive two identity objects, A and B, each as a cutout photo with its name. They come from different cultural contexts. In this method the participants take symbolic and aesthetic features from both identity objects and pour them into a neutral everyday object: a vase, a bowl or candlesticks. The hybrid is made as one neutral ceramic object.

For each identity object return:
- function: its everyday, practical use, 1–3 words, lowercase (e.g. "lighting", "head covering")
- features: 3–4 of each kind:
  - kind "symbolic": symbolic, spiritual, ritual or cultural meanings the object carries for the people who use it (e.g. for a Chanukah lamp "spreading light", "the miracle", "memory"; for a keffiyeh "protection", "belonging", "resistance").
  - kind "aesthetic": distinctive aesthetic qualities of its form that could be translated into ceramic: silhouette, proportion, rhythm, repetition, symmetry, a gesture, an ornament reduced to relief (e.g. "row of eight lights", "filigree openwork", "checkered grid", "draping folds", "fringe").
  For each feature:
  - label: 1–3 words, lowercase
  - text: one short sentence for the participants: what it is and where it comes from
  - ceramic: 1–2 sentences in English for an image model: how this feature could live in a neutral, single-colour ceramic object, through its form, proportions, openings, relief, presence or the way it is used. Never by printing patterns or symbols on the surface.

Be respectful and precise about each culture; do not invent meanings an object does not have. The hybrid should open interpretation rather than illustrate: the meaning emerges from the new combination, not from copied symbols, patterns or materials.`,
    userTemplate: 'A is "{nameA}". B is "{nameB}". Find the features of both.',
    imagePrompt: `Create one photograph of a neutral ceramic object: {neutral}, into which symbolic and aesthetic features of two identity objects from different cultures are poured.

The first image is the {nameA}. From it, the object takes:
{fromA}
The second image is the {nameB}. From it, the object takes:
{fromB}

The object stays recognisable as {neutral}, and both sources can be felt in it, combined into one coherent form. The features live in its form, proportions, openings, relief, presence and the way it is used.
The whole object is one neutral ceramic piece: {ceramic} Do not copy the original materials, colours or patterns of either object (no fabric, no metal, no printed pattern, no symbols drawn on the surface): the meaning emerges from the new combination, not from the original materials.
{form}
{references}{previous}
Show the whole object alone, centred, on a plain light grey studio background with a soft shadow under it, even light, product photograph. No text, no people, no hands.`,
    nothingText: "- nothing from this object",
    sendInspiration: true,
    referencesText:
      "{images} show the Yantra di Terracotta ceramics by Ettore Sottsass (1969), only as a reference for their spirit: an archetypal, totemic, ritual presence in plain ceramic, with simple geometric relief. Do not copy their forms.\n",
    previousText:
      "The last image is the current version of this hybrid. The participants changed: {changes}. Make these changes clearly and visibly (the difference must be obvious when the two images are compared), and keep everything else as in the last image.\n",
    neutralVase: "a vase",
    neutralBowl: "a bowl",
    neutralCandlesticks: "a pair of candlesticks (two matching pieces)",
    ceramicWhite: "matte white clay, one colour only, no decoration.",
    ceramicTerracotta: "natural unglazed terracotta, warm red-brown, one colour only, no decoration.",
    ceramicRed: "one glossy red glaze over the whole object, one colour only, no decoration.",
    ceramicBlue: "one glossy light-blue glaze over the whole object, one colour only, no decoration.",
    ceramicBlack: "one deep glossy black glaze over the whole object, one colour only, no decoration.",
    formSculptural:
      "It is a totem: an autonomous, symbolic ceramic object with no practical use, a presence to concentrate on, like a yantra in an empty room. The everyday object is only evoked.",
    formLeaningSculptural:
      "It is mostly a symbolic object, oversized and totemic, with only a hint of the everyday object's use.",
    formBetween:
      "It sits between symbol and use: an oversized object that could still be used, but reads first as a symbolic presence.",
    formLeaningFunctional:
      "It is mostly a usable everyday object at its normal scale, with its symbolic presence clearly felt.",
    formFunctional:
      "It is a fully functional everyday object someone would use at home every day; the meaning lives quietly in how it is used and how it looks.",
  },
  negotiation: {
    name: "Negotiation",
    instruction: "Adjust the balance",
    principle:
      "Create different hybrids from the same two objects by deciding together how much each contributes to the hybrid’s form, material or use.",
    rules: `Set a slider between two qualities, such as standing and hanging.
Generate a hybrid. Agree on one adjustment and generate another. How could each version be used?`,
    loadingText: "Mapping both objects, quality by quality…",
    chooseText: "Move each slider toward one object or the other, then generate.",
    loadingImage: "Balancing the hybrid…",
    resetAllButton: "Reset all choices",
    addPlaceholder: "Add a quality, e.g. sound",
    addButton: "Add slider",
    addingText: "Placing the objects on it…",
    oneChangeText: "One adjustment at a time: generate it, or reset it.",
    oneChange: true,
    model: "claude-opus-5-5",
    effort: "medium",
    system: `You help participants of a co-design workshop create hybrid objects, following one design method.

Method: {name}
Design principle: {principle}
Rules:
{rules}

You receive two identity objects, A and B, each as a cutout photo with its name. They come from different cultural contexts. The two participants negotiate their hybrid on sliders: each slider is one general quality, running from object B at one end to object A at the other. Moving a slider decides how much each object contributes to that quality of the hybrid.

The fixed qualities, with what to look at for each:
{axes}

Describe what is really there, precisely and respectfully toward each culture; do not invent meanings an object does not have.`,
    userTemplate: `A is "{nameA}". B is "{nameB}". For every fixed quality, describe where each object stands: its tendency on that quality, so the participants can see what they are negotiating.
For each quality return key, and for A and for B:
- label: 1–4 words, lowercase, concrete and different from the other object's (e.g. colour: "black-white check" / "polished gold"; users: "one wearer" / "the whole family"; placement: "draped on the body" / "standing on a sill")
- detail: one sentence in English for an image model: exactly what this quality looks like in the object, so it can be carried into a hybrid.`,
    axisTemplate: `A is "{nameA}". B is "{nameB}". The participants added a slider for the quality "{quality}". Describe where each object stands on it.
Return:
- label: the quality's name, 1–3 words, capitalised (keep the participants' word if it is clear)
- A and B: label (1–4 words, lowercase, concrete, different from the other's) and detail (one sentence in English for an image model: what this quality is in the object). If the quality is absent from an object, say what that absence is (e.g. "silent").`,
    imagePrompt: `Create one photograph of a single new hybrid object made from two identity objects from different cultures.
The first image is the {nameA}. The second image is the {nameB}.
The two participants negotiated how much each object contributes to every quality of the hybrid:
{balance}
Follow every balance closely: where a quality is taken from one object, it must clearly come from that object; where it is shared, both must be visible in it. The result is one coherent, believable object, not two objects side by side, and both sources stay recognisable.
{previous}
Show the whole object alone, centred, on a plain light grey studio background with a soft shadow under it, even light, product photograph. No text, no people, no hands.`,
    balance0: "entirely from the {nameB}: {poleB}.",
    balance1: "mostly from the {nameB}: {poleB}; with a clear trace of the {nameA}: {poleA}.",
    balance2: "an even balance of both: {poleB} from the {nameB}, and {poleA} from the {nameA}.",
    balance3: "mostly from the {nameA}: {poleA}; with a clear trace of the {nameB}: {poleB}.",
    balance4: "entirely from the {nameA}: {poleA}.",
    previousText:
      "The last image is the current version of this hybrid. The participants agreed on one adjustment: {changes}. Make this change clearly and visibly (the difference must be obvious when the two images are compared), and keep everything else as in the last image.\n",
  },
  plusMinus: {
    name: "Plus and Minus",
    instruction: "Layer and reveal",
    principle:
      "Flatten both objects into semi-transparent layers, and play with adding, removing and reordering them until a hybrid object appears.",
    loadingText: "Flattening both objects into transparent sheets…",
    emptyText: "Drag sheets here from both sides",
    clickHint: "Drag a sheet in as many times as you like · click it to turn, resize or change its layer",
    needText: "Use at least one sheet from each object",
    fullText: "The pile is full: take a sheet out to add another",
    clearButton: "Clear the pile",
    restoreButton: "Bring the pile back",
    objectButton: "Make it an object",
    objectLoadingText: "Turning the layers into one object…",
    keepButton: "Keep this one",
    againButton: "Again",
    backButton: "Back to the layers",
    scaleLabel: "More sculptural · more functional",
    useQuestion: "What is it for?",
    usesLoading: "Looking for ideas…",
    usePlaceholder: "Or write your own",
    useOwnButton: "Use this",
    surpriseButton: "Surprise us",
    opacity: 70,
    model: "claude-opus-5-5",
    effort: "medium",
    partsSystem: `You take an identity object apart for a co-design game inspired by Bruno Munari and Giovanni Belgrano's "Più e meno": every part is printed on its own transparent sheet, and players stack and remove sheets from two objects until a hybrid object appears.

Look at the cutout photo of the object "{name}". Return 3–5 parts that together carry the object's identity. Choose parts that are clearly different from each other in silhouette, and that stay readable when they are flattened and seen through one another: structural elements, ornaments, a piece of the pattern or material. Each part is one connected piece that could be cut out of the object. No part may be the whole object, or nearly the whole object: when most of the object is one body, take a section of it. No part may contain another part you return. One or two parts should be large (size 0.5–0.8), the others smaller.

For each part return:
- name: 1–4 words, lowercase
- look: one English sentence describing exactly what the part looks like (shape, material, colour, texture, pattern), as seen in the photo
- size: the part's longest side relative to the whole object, between 0.1 and 1`,
    usesSystem: `Two participants of a co-design workshop, from two communities, stacked see-through layers taken from two identity objects, a {nameA} and a {nameB}, into one composition. It will become one new, useful object for the shared life of both communities. They now choose what it is for, and you give them ideas to talk about.

Look at the composition and suggest exactly three uses.
- Each use grows out of what is really in the composition: its shapes, materials, sizes, repeats and overlaps. It must be possible to build it from these parts.
- The three are clearly different from each other: different kinds of objects, situations or places.
- At least two are for something people of both communities could do together or for each other.
- Do not simply repeat what the {nameA} or the {nameB} is used for now.
- Be respectful of the meaning both objects have for their communities: nothing that degrades, mocks or trivialises them, and no use of religious or national symbols that either community could find offensive.

Write each use as a short, concrete phrase in plain English of at most 8 words, starting with "a" or "an", for example "a lantern for a shared doorway". No explanations.`,
    useText:
      "The two people decided what it is for: {use}. The object must clearly be exactly that and really work for it; do not choose another use. This comes before the exact positions in the composition: turn, tilt and move the parts as far as the use needs (a surface that holds things lies flat, an opening faces the way it is used), and keep their order and overlaps where possible. Show it from an angle where the use is easy to see.",
    partPrompt: `From the {objectName} in this photo, make a flat two-dimensional image of ONLY this one part, alone and complete: {part}. {look}
Show it completely flat, like a screen print or a paper cut-out: a straight front elevation (or a straight top view for something that lies flat), as if pressed between two sheets of glass. No perspective and no three-quarter view: a round rim seen from the side is a straight line, never an ellipse, and no inside or top surface is visible. Cloth lies spread out flat, not draped, folded or worn. No thickness, no shadow, no shading that suggests volume. Keep a clear, simple silhouette.
Keep the part's real colours, pattern and material texture faithful to the photo.
Nothing else: no other parts of the object, no person, no hands, no text, no frame.
Centred, filling most of the image, on a perfectly flat, uniform chroma-green background (#00FF00) with no gradient. If the part itself is green, use a flat magenta background (#FF00FF) instead. Sharp edges.`,
    objectPrompt: `The first image is a composition of flat, semi-transparent layers that two people stacked on top of each other. Each layer shows one part taken from an identity object, the {nameA} or the {nameB}, or a complete object. From the top of the pile to the bottom the layers are: {layers}. The images after the first show each different part in this list once, in the order they first appear, not see-through, so you can see their materials, colours and patterns.
Turn this composition into ONE single, new, physical object that could really be made: a three-dimensional object, not a flat collage.
- Keep the composition: its overall silhouette, the position, direction and relative size of the parts, and where they overlap. A part that was enlarged or made small in the composition is large or small in the object too.
- Repeated parts are repeated on purpose. The finished object contains exactly: {counts}. Count them before you finish: every copy is separately visible in the picture, none is merged, hidden or left out.
- The order of the layers matters. What is on top of the pile is at the front or outside of the object; what is lower is behind or inside it, and shows through, between or around the parts in front (through openings, open work, mesh, glass or thin cloth).
- Use every part in the list, recognisable in its material, colour and pattern, and ONLY these parts. The two people chose what to leave out: unless the list says "the complete" object, do not rebuild the complete {nameA} or {nameB}, and do not add other parts of them that are not in the list. Only add what is needed to join the parts.
- Every part is attached with real joints, seams, bindings or fittings. Nothing floats or lies loose.
- Both identities must remain recognisable in the new object.
{form}
Show the whole object alone and complete, centred, on a plain light grey studio background with a soft shadow under it, even light, product photograph. No text, no people, no hands.`,
    formSculptural:
      "It is a sculpture: an expressive, autonomous form with no practical use. Keep the free angles and the play of overlapping layers.",
    formLeaningSculptural:
      "It is mostly a sculpture, with only a hint of a possible use: something could rest on it, hang from it or be held by it.",
    formBetween:
      "It sits between sculpture and use: an object with a clear possible function that still reads first as an expressive form.",
    formLeaningFunctional:
      "It is mostly a usable object, for example a lamp, a screen, a vessel, a stand, a holder or something worn, whose form comes from the layers. Straighten and reorganise the parts only as much as needed for it to work.",
    formFunctional:
      "It is a fully functional everyday object that someone would use at home. Decide what it is from the parts and their layers, and reorganise them as needed so it clearly works, keeping both identities recognisable.",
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
