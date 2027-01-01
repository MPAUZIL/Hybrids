"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, mergeSettings, type Settings } from "@/lib/settings-defaults";
import ProjectsPanel from "@/components/admin/ProjectsPanel";

type Kind = "text" | "textarea" | "code" | "number" | "effort" | "claudeModel" | "geminiModel" | "checkbox" | "aspect" | "range";

interface FieldDef {
  path: string;
  label: string;
  help?: string;
  kind: Kind;
  rows?: number;
  /** For numbers and sliders; 1–12 when not given. */
  min?: number;
  max?: number;
}

interface SectionDef {
  id: string;
  title: string;
  intro: string;
  fields: FieldDef[];
}

const CLAUDE_PRESETS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5: best quality (default)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5: faster and about half the price" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5: fastest and cheapest" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2: most capable, slowest and most expensive" },
];

const EFFORTS =["default", "low", "medium", "high", "xhigh", "max"];
const ASPECTS = ["", "1:1", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9", "4:5", "5:4", "21:9"];

const SECTIONS: SectionDef[] = [
  {
    id: "projects",
    title: "Projects",
    intro: "Create a project for each pair of participants. Each gets a link (or QR code) to open on their phone; on one computer, open each participant in a phone-size window and the shared screen with “Open shared screen”. A new project goes on the shared screen (/phase-b). Data is saved in data/project_N/ and exported to exports/.",
    fields: [],
  },
  {
    id: "phaseA",
    title: "Phase A texts",
    intro: "Every text the participant sees in steps A1–A14, in order.",
    fields: [
      { path: "phaseA.welcome.greeting", label: "Step A1, screen 1: greeting", kind: "text" },
      { path: "phaseA.welcome.question", label: "Step A1, screen 1: language question", kind: "text" },
      { path: "phaseA.welcome.english", label: "Step A1, screen 1: English button", kind: "text" },
      { path: "phaseA.welcome.hebrew", label: "Step A1, screen 1: Hebrew button (not active yet)", kind: "text" },
      { path: "phaseA.welcome.arabic", label: "Step A1, screen 1: Arabic button (not active yet)", kind: "text" },
      { path: "phaseA.welcome.soon", label: "Step A1, screen 1: under the buttons that are not active yet", kind: "text" },
      { path: "phaseA.inviteText", label: "Step A1, screen 2: invitation", kind: "textarea", rows: 4 },
      { path: "phaseA.inviteQuestion", label: "Step A1, screen 2: question", kind: "text" },
      { path: "phaseA.inviteButton", label: "Step A1, screen 2: button", kind: "text" },
      { path: "phaseA.consentText", label: "Step A1, screen 3: consent", kind: "textarea", rows: 5 },
      { path: "phaseA.acceptButton", label: "Step A1, screen 3: accept button", kind: "text" },
      { path: "phaseA.declineButton", label: "Step A1, screen 3: decline button (back to screen 1, nothing saved)", kind: "text" },
      { path: "phaseA.detailsTitle", label: "Steps A2–A3: title of the form", kind: "text" },
      { path: "phaseA.firstNameLabel", label: "Steps A2–A3: first name", kind: "text", help: "Required. This is the only name the partner and the shared screen show." },
      { path: "phaseA.lastNameLabel", label: "Steps A2–A3: last name", kind: "text", help: "Not required. Shown only on this page and in the export." },
      { path: "phaseA.identityLabel", label: "Steps A2–A3: cultural background", kind: "text", help: "Required." },
      { path: "phaseA.identityHint", label: "Steps A2–A3: examples under “cultural background”", kind: "text" },
      { path: "phaseA.detailsButton", label: "Steps A2–A3: button", kind: "text" },
      { path: "phaseA.detailsMissing", label: "Steps A2–A3: message under a required field left empty", kind: "text" },
      { path: "phaseA.objectGuide", label: "Step A4, screen 1: guidance", kind: "textarea", rows: 3 },
      { path: "phaseA.objectThemeGuide", label: "Step A4, screen 1: guidance while the shared theme is on", kind: "textarea", rows: 4, help: "{theme} = the shared theme. Switch it on and write the theme at the top of the Projects tab." },
      { path: "phaseA.objectGuideButton", label: "Step A4, screen 1: button", kind: "text" },
      { path: "phaseA.objectIntro", label: "Step A4, screen 2: text above the choices", kind: "textarea", rows: 2 },
      { path: "phaseA.objectBackButton", label: "Step A4, screen 2: link back to screen 1", kind: "text" },
      { path: "phaseA.uploadText", label: "Step A5: upload", kind: "text" },
      { path: "phaseA.uploadRightsText", label: "Step A5: full rights statement", kind: "textarea", rows: 4, help: "Closed at first; opens from the link." },
      { path: "phaseA.uploadRightsCheckbox", label: "Step A5: rights checkbox", kind: "textarea", rows: 2, help: "The participant must tick it before uploading; the time of confirmation is saved and exported. Because the full statement is closed, this sentence should name what is agreed to." },
      { path: "phaseA.uploadRightsLink", label: "Step A5: link that opens the full statement", kind: "text" },
      { path: "phaseA.noPhotoButton", label: "Steps A6–A7: button that opens gallery and web search", kind: "text" },
      { path: "phaseA.backToUploadButton", label: "Steps A6–A7: button back to upload", kind: "text" },
      { path: "phaseA.themeHint", label: "Steps A6–A7: line above the gallery and search while the shared theme is on", kind: "text", help: "{theme} = the shared theme" },
      { path: "phaseA.galleryText", label: "Step A6: gallery", kind: "text", help: "Pictures come from the Identity_objects_gallery folder. Add files there; the file name becomes the caption." },
      { path: "phaseA.searchText", label: "Step A7: web search", kind: "text", help: "Search returns only openly licensed images (Openverse, fallback Wikimedia Commons)." },
      { path: "phaseA.searchPlaceholder", label: "Step A7: search box placeholder", kind: "text" },
      { path: "phaseA.confirmText", label: "Step A9: confirm by naming", kind: "text" },
      { path: "phaseA.confirmButton", label: "Step A9: confirm button", kind: "text" },
      { path: "phaseA.answersText", label: "Steps A10–A11: text above the questions", kind: "textarea", rows: 2 },
      { path: "phaseA.answersQuestions.why", label: "Step A10: question 1", kind: "text", help: "Questions 1–4 are the same as in step B4 (Phase B texts tab), so the answers can be compared. If you change one here, change it there too. The answers are shown on the shared screen and sent to Claude for the labels and in Method 4." },
      { path: "phaseA.answersQuestions.who", label: "Step A10: question 2", kind: "text" },
      { path: "phaseA.answersQuestions.where", label: "Step A10: question 3", kind: "text" },
      { path: "phaseA.answersQuestions.when", label: "Step A10: question 4", kind: "text" },
      { path: "phaseA.answersQuestions.memory", label: "Step A11: question 5, a memory", kind: "text", help: "Not shown on the shared screen or sent to the methods; sent to Claude only for the labels of step A12." },
      { path: "phaseA.answersButton", label: "Steps A10–A11: button", kind: "text" },
      { path: "phaseA.answersMissing", label: "Steps A10–A11: message under an empty answer", kind: "text" },
      { path: "phaseA.answersCount", label: "Steps A10–A11: word counter (from 40 words)", kind: "text", help: "Placeholders: {n} {max}" },
      { path: "phaseA.answersTooLong", label: "Steps A10–A11: message under an answer that is too long", kind: "text", help: "Placeholder: {max} (50 words)" },
      { path: "phaseA.renderingLoading", label: "Step A12: while the studio picture is created", kind: "text" },
      { path: "phaseA.rerenderButton", label: "Step A12: button to create the picture again", kind: "text" },
      { path: "phaseA.renderFallbackNote", label: "Step A12: note when Gemini failed and the own photo is used", kind: "text" },
      { path: "phaseA.featuresLoading", label: "Step A12: while the labels are found", kind: "text" },
      { path: "phaseA.featuresText", label: "Step A13: text above the labelled picture", kind: "textarea", rows: 3, help: "The participant edits the labels directly on the picture (no chat, no AI)." },
      { path: "phaseA.moveButton", label: "Step A13: move-on button", kind: "text" },
      { path: "phaseA.finalText", label: "Step A14: final text", kind: "textarea", rows: 3, help: "{partner} = the partner’s first name" },
      { path: "phaseA.partnerFallback", label: "Step A14: used while the partner’s name is unknown", kind: "text" },
    ],
  },
  {
    id: "phaseB",
    title: "Phase B texts",
    intro: "Texts on the shared screen (/phase-b): the waiting screen, the live view while the pair is on their phones, and steps B1, B2 and B4.",
    fields: [
      { path: "phaseB.idleTitle", label: "Waiting screen: title", kind: "text" },
      { path: "phaseB.idleText", label: "Waiting screen: text", kind: "text" },
      { path: "phaseB.workingText", label: "Live view: while a participant has not chosen an object yet", kind: "text" },
      { path: "phaseB.readyLabel", label: "Live view: badge when a participant finished Phase A", kind: "text" },
      { path: "phaseB.b1Title", label: "Step B1: title", kind: "text" },
      { path: "phaseB.b1Text", label: "Step B1: text", kind: "textarea", rows: 3 },
      { path: "phaseB.moveButton", label: "Steps B1–B2: move-on button", kind: "text" },
      { path: "phaseB.b1Confirm", label: "Step B1: question after the move-on button", kind: "text" },
      { path: "phaseB.yesButton", label: "Steps B1 and B4: yes", kind: "text" },
      { path: "phaseB.notYetButton", label: "Steps B1 and B4: not yet", kind: "text" },
      { path: "phaseB.b2Sentences", label: "Step B2: the four sentences over the sea film", kind: "textarea", rows: 7, help: "Four sentences, each on its own line; the fourth is the question. After Save, the shared screen changes within a few seconds." },
      { path: "phaseB.b2Darkness", label: "Step B2: how dark the film is (%)", kind: "range", min: -20, max: 80, help: "0 = the film as it is. To the right it gets darker, to the left a little brighter. The sentences and the button stay bright. After Save, the shared screen changes within a few seconds." },
      { path: "phaseB.b3Title", label: "Step B3: title", kind: "text" },
      { path: "phaseB.b3Text", label: "Step B3: instructions", kind: "textarea", rows: 4 },
      { path: "phaseB.b3Preparing", label: "Step B3: while the objects are prepared", kind: "text" },
      { path: "phaseB.b3Bank", label: "Step B3: title of the bank of products", kind: "text" },
      { path: "phaseB.b3BankEmpty", label: "Step B3: empty bank", kind: "text" },
      { path: "phaseB.b3BankText", label: "Step B3: when there are products", kind: "text" },
      { path: "phaseB.b3Choose", label: "Step B3: choose the final object", kind: "text" },
      { path: "phaseB.b3Confirm", label: "Step B3: question before the final choice", kind: "text" },
      { path: "phaseB.b3Close", label: "Step B3: close a product", kind: "text" },
      { path: "phaseB.b3Back", label: "Step B3: back to the menu", kind: "text" },
      { path: "phaseB.b3LeaveQuestion", label: "Step B3: question when leaving a method", kind: "text" },
      { path: "phaseB.b3Leave", label: "Step B3: leave", kind: "text" },
      { path: "phaseB.b3Stay", label: "Step B3: stay", kind: "text" },
      { path: "phaseB.b4Title", label: "Step B4: title", kind: "text" },
      { path: "phaseB.b4Text", label: "Step B4: text above the four questions", kind: "textarea", rows: 2 },
      { path: "phaseB.b4Why", label: "Step B4: question 1", kind: "text" },
      { path: "phaseB.b4Who", label: "Step B4: question 2", kind: "text" },
      { path: "phaseB.b4Where", label: "Step B4: question 3", kind: "text" },
      { path: "phaseB.b4When", label: "Step B4: question 4", kind: "text" },
      { path: "phaseB.b4Continue", label: "Step B4: continue button", kind: "text" },
      { path: "phaseB.b4AllFour", label: "Step B4: while an answer is missing", kind: "text" },
      { path: "phaseB.b4FollowText", label: "Step B4: text above the follow-up questions", kind: "textarea", rows: 2 },
      { path: "phaseB.b4Skip", label: "Step B4: skip a follow-up question", kind: "text" },
      { path: "phaseB.b4Unskip", label: "Step B4: undo a skip", kind: "text" },
      { path: "phaseB.b4Skipped", label: "Step B4: a skipped question", kind: "text" },
      { path: "phaseB.b4AnswerOrSkip", label: "Step B4: while a follow-up question is open", kind: "text" },
      { path: "phaseB.b4NoHybrid", label: "Step B4: when no hybrid object is chosen", kind: "text" },
      { path: "phaseB.b4Reading", label: "Step B4: while Claude reads the answers", kind: "text" },
      { path: "phaseB.b4Writing", label: "Step B4: while Claude writes the storyboard", kind: "text" },
      { path: "phaseB.b4Updating", label: "Step B4: while Claude changes the storyboard", kind: "text" },
      { path: "phaseB.b4Drawing", label: "Step B4: while a picture is drawn", kind: "text" },
      { path: "phaseB.b4Roles", label: "Step B4: the six panels, one role per line", kind: "textarea", rows: 6 },
      { path: "phaseB.b4ReviseText", label: "Step B4: text above the change request", kind: "text" },
      { path: "phaseB.b4RevisePlaceholder", label: "Step B4: placeholder of the change request", kind: "text" },
      { path: "phaseB.b4ReviseButton", label: "Step B4: update button", kind: "text" },
      { path: "phaseB.b4ClarifyPlaceholder", label: "Step B4: placeholder of the answer to Claude’s question", kind: "text" },
      { path: "phaseB.b4ClarifyCancel", label: "Step B4: drop the change request", kind: "text" },
      { path: "phaseB.b4Changed", label: "Step B4: badge on a changed panel", kind: "text" },
      { path: "phaseB.b4Version", label: "Step B4: version button", kind: "text", help: "Placeholder: {n}" },
      { path: "phaseB.b4Error", label: "Step B4: when the AI fails", kind: "text" },
      { path: "phaseB.b4Retry", label: "Step B4: try again", kind: "text" },
      { path: "phaseB.b4WithoutQuestions", label: "Step B4: when the follow-up questions fail", kind: "text" },
      { path: "phaseB.b4DrawAgain", label: "Step B4: when a picture fails", kind: "text" },
      { path: "phaseB.b4Approve", label: "Step B4: approve button", kind: "text" },
      { path: "phaseB.b4Confirm", label: "Step B4: question after the approve button", kind: "text" },
      { path: "phaseB.afterText", label: "After B4: shown until the next step is specified", kind: "text" },
    ],
  },
  {
    id: "naming",
    title: "Naming (B3)",
    intro: "Step B3: when the pair approves an object, Claude describes it in one sentence for the storyboard, and names it if they didn't. It sees the picture and the names of the two objects. Method 7 (Side by Side) already has both.",
    fields: [
      { path: "naming.model", label: "Claude model", kind: "claudeModel" },
      { path: "naming.effort", label: "Effort", kind: "effort" },
      { path: "naming.system", label: "System prompt", kind: "code", rows: 10 },
      { path: "naming.userTemplate", label: "Request message", kind: "code", rows: 2, help: "Placeholders: {nameA} {nameB} {method}" },
    ],
  },
  {
    id: "storyboard",
    title: "Storyboard (B4)",
    intro: "Step B4 on the shared screen. Claude sees the hybrid object and what the pair wrote (never their names, identities or Phase A answers), asks at most two follow-up questions per answer, writes six panels and changes them on request. Gemini draws each panel with the model of the Image tab.",
    fields: [
      { path: "storyboard.model", label: "Claude model", kind: "claudeModel" },
      { path: "storyboard.effort", label: "Effort", kind: "effort" },
      { path: "storyboard.askSystem", label: "System prompt: follow-up questions", kind: "code", rows: 16, help: "The app allows at most two rounds with one question per answer, whatever the prompt says." },
      { path: "storyboard.writeSystem", label: "System prompt: writing the storyboard", kind: "code", rows: 22, help: "Placeholder: {roles} (the six roles from the Phase B texts tab)" },
      { path: "storyboard.reviseSystem", label: "System prompt: changing the storyboard", kind: "code", rows: 16, help: "Placeholder: {roles}. Panels Claude does not return stay exactly as they were." },
      { path: "storyboard.style", label: "Illustration style (inserted as {style})", kind: "textarea", rows: 3 },
      { path: "storyboard.imagePrompt", label: "Gemini prompt: draw a panel", kind: "code", rows: 14, help: "Sent with photo 1 = the hybrid object. Placeholders: {name} {style} {setting} {characters} {scene}" },
      { path: "storyboard.peoplePrompt", label: "Gemini prompt: the recurring people", kind: "code", rows: 6, help: "Drawn once on a plain background and sent with every panel, so the people stay the same. Placeholders: {style} {characters}" },
      { path: "storyboard.peopleText", label: "Added when the picture of the people is sent", kind: "textarea", rows: 4, help: "Placeholder: {n} (number of the photo)" },
      { path: "storyboard.previousText", label: "Added when a panel is drawn again after a change", kind: "textarea", rows: 3, help: "Placeholder: {n}" },
    ],
  },
  {
    id: "features",
    title: "Studio picture & labels",
    intro: "Steps A12–A13. First Gemini turns the participant’s photo into a studio picture on black. Then Claude sees that picture, the object’s name, the participant’s five answers from steps A10–A11 (never their name or identity) and names the colours, materials, textures and parts, each with a point on the picture; the app draws the labels and arrows. In step A13 the participant corrects the labels directly on the picture, without AI.",
    fields: [
      {
        path: "rendering.model",
        label: "Gemini image model (studio picture)",
        kind: "geminiModel",
        help: "Leave empty to use the model of the Image tab, else GEMINI_IMAGE_MODEL from .env.local (or gemini-2.5-flash-image). If Gemini fails, the participant’s own photo is labelled instead.",
      },
      { path: "rendering.prompt", label: "Studio picture prompt", kind: "code", rows: 12, help: "Sent to Gemini together with the participant’s photo. Placeholders: {object_name} (the name the participant gave the object) and {background_colour} (green, blue or magenta, whichever the photo has least of; the app then removes it, so keep it in the prompt)." },
      { path: "rendering.aspectRatio", label: "Studio picture aspect ratio", kind: "aspect", help: "Empty = the model decides." },
      { path: "features.model", label: "Claude model (labels)", kind: "claudeModel" },
      { path: "features.effort", label: "Effort", kind: "effort" },
      { path: "features.system", label: "System prompt: labelling the picture", kind: "code", rows: 16, help: "Claude returns parts, materials, colours (with a hex code) and textures, each with one point in pixels of the studio picture. At most 12 labels are kept." },
    ],
  },
  {
    id: "clash",
    title: "Method 1: Clash",
    intro: "The shared screen at /mechanisms/clash. Claude studies both cutouts and proposes 4 alternatives; Gemini draws each one; after the pair chooses, the sliders change the parameters and Gemini draws new versions. Slider names and the words each slider stop adds to the image prompt are in lib/mechanisms/clash.ts.",
    fields: [
      { path: "clash.name", label: "Name", kind: "text" },
      { path: "clash.inspiration", label: "Background inspiration (sent to Claude, not shown)", kind: "textarea", rows: 4 },
      { path: "clash.instruction", label: "Instruction on the start button (creates the 4 alternatives)", kind: "text" },
      { path: "clash.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "clash.rules", label: "Rules (one per line)", kind: "textarea", rows: 6 },
      { path: "clash.model", label: "Claude model", kind: "claudeModel" },
      { path: "clash.effort", label: "Effort", kind: "effort" },
      {
        path: "clash.system",
        label: "System prompt: analysis and 4 alternatives",
        kind: "code",
        rows: 22,
        help: "Placeholders: {name} {inspiration} {principle} {rules} {actions}. Claude returns parts and features for each object, and 4 alternatives with a value for every slider.",
      },
      { path: "clash.userTemplate", label: "Request message", kind: "code", rows: 2, help: "Placeholders: {nameA} {nameB}" },
      {
        path: "clash.imageTemplate",
        label: "Image prompt (every version)",
        kind: "code",
        rows: 20,
        help: "Sent to Gemini with photo 1 = base object, photo 2 = the other object (and photo 3 = the current version, when the base stays the same). Placeholders: {baseName} {donorName} {feature} {place} {action} {scale} {contrast} {finish} {func} {order} {idea} {previous}",
      },
      { path: "clash.previousText", label: "Image prompt: text for photo 3", kind: "textarea", rows: 2, help: "Inserted as {previous}. Placeholder: {changes} (the sliders that moved, e.g. “Action: Overlay → Replace”)." },
    ],
  },
  {
    id: "selfOrganization",
    title: "Method 2: Self-Organization",
    intro: "The shared screen at /mechanisms/self-organization. Claude splits each object into 4–5 components; Gemini draws each component alone, which becomes a transparent cutout. This happens once per object: the result is kept in mechanisms/components/<object>/ (delete that folder to decompose again). The components then move and pile up in the browser; clicks let chance move the box, after which the parts gather on its floor. \"Make it an object\" sends a picture of that arrangement to Gemini, which draws it as one object, first in between; then the scale over the object moves it towards sculptural or functional, starting from the object on screen. Parameter names: lib/mechanisms/self-organization.ts.",
    fields: [
      { path: "selfOrganization.name", label: "Name", kind: "text" },
      { path: "selfOrganization.instruction", label: "Instruction on the start button (decomposes the objects)", kind: "text" },
      { path: "selfOrganization.principle", label: "Principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "selfOrganization.loadingText", label: "Loading: decomposing", kind: "text" },
      { path: "selfOrganization.clickHint", label: "Hint on the space", kind: "text" },
      { path: "selfOrganization.objectButton", label: "Button: turn the arrangement into an object", kind: "text" },
      { path: "selfOrganization.objectLoadingText", label: "Loading: making the object", kind: "text" },
      { path: "selfOrganization.keepButton", label: "Button: keep the object", kind: "text" },
      { path: "selfOrganization.againButton", label: "Button: draw the object again", kind: "text" },
      { path: "selfOrganization.backButton", label: "Button: back to the box", kind: "text" },
      { path: "selfOrganization.model", label: "Claude model", kind: "claudeModel" },
      { path: "selfOrganization.effort", label: "Effort", kind: "effort" },
      { path: "selfOrganization.decomposeSystem", label: "System prompt: components of one object", kind: "code", rows: 16, help: "Placeholder: {name}. Claude returns for each component: name, look (for Gemini), count (copies) and size (relative to the object)." },
      { path: "selfOrganization.componentPrompt", label: "Gemini prompt: one component", kind: "code", rows: 8, help: "Sent with the object's cutout. Placeholders: {objectName} {component} {look}" },
      { path: "selfOrganization.objectPrompt", label: "Gemini prompt: the arrangement becomes one object", kind: "code", rows: 10, help: "Sent with a picture of the parts as they lie in the box, then both objects' cutouts. Placeholders: {nameA} {nameB} {form} (one of the five texts below, from the scale)." },
      { path: "selfOrganization.scaleLabel", label: "Label of the scale over the object", kind: "text" },
      { path: "selfOrganization.shiftText", label: "Gemini: moving an object along the scale", kind: "code", rows: 3, help: "Added to the prompt when the scale moves on an object on screen; that object is sent as the fourth image. Placeholders: {from} (where it was on the scale), {step} (a step / a big step), {direction} (towards sculpture / towards use)." },
      { path: "selfOrganization.formSculptural", label: "Scale 1 of 5: Sculptural", kind: "code", rows: 3 },
      { path: "selfOrganization.formLeaningSculptural", label: "Scale 2 of 5: leaning sculptural", kind: "code", rows: 3 },
      { path: "selfOrganization.formBetween", label: "Scale 3 of 5: between", kind: "code", rows: 3 },
      { path: "selfOrganization.formLeaningFunctional", label: "Scale 4 of 5: leaning functional", kind: "code", rows: 3 },
      { path: "selfOrganization.formFunctional", label: "Scale 5 of 5: Functional", kind: "code", rows: 3 },
    ],
  },
  {
    id: "split",
    title: "Method 3: Split",
    intro: "The shared screen at /mechanisms/split. After Branzi's split-page books: both objects are on the same square, cut into strips, and each strip flips on its own. The original cutouts are used as they are; for the abstracted version Gemini redraws each object once as a black line drawing, kept in mechanisms/lines/<object>.png (delete it, or use \u201cDraw again\u201d, to redraw). Parameter names: lib/mechanisms/split.ts.",
    fields: [
      { path: "split.name", label: "Name", kind: "text" },
      { path: "split.instruction", label: "Instruction on the start button", kind: "text" },
      { path: "split.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "split.rules", label: "Rules (one per line; not shown on the screen)", kind: "textarea", rows: 4 },
      { path: "split.clickHint", label: "Hint on the strips", kind: "text" },
      { path: "split.captureButton", label: "Button: capture", kind: "text" },
      { path: "split.loadingLines", label: "Loading: line drawings", kind: "text" },
      { path: "split.linePrompt", label: "Gemini prompt: line drawing of one object", kind: "code", rows: 10, help: "Sent with the object's cutout (on white). Placeholder: {name}. The white of the result becomes transparent." },
      { path: "split.objectButton", label: "Button: turn the strips into an object", kind: "text" },
      { path: "split.objectLoadingText", label: "Loading: making the object", kind: "text" },
      { path: "split.keepButton", label: "Button: keep the object", kind: "text" },
      { path: "split.againButton", label: "Button: again", kind: "text" },
      { path: "split.backButton", label: "Button: back to the strips", kind: "text" },
      { path: "split.objectPrompt", label: "Gemini prompt: the strips become one object", kind: "code", rows: 18, help: "Sent with image 1 = the strips as arranged, image 2 = Participant 1's object, image 3 = Participant 2's object (the photos; their line drawings when the object is to be a line drawing). Placeholders: {nameA} {nameB} {strips} (top to bottom, e.g. “1. Keffiyeh, band 3 of 10, pushed right”) {removed} {cuts} {form} {output}" },
      { path: "split.removedText", label: "Text for removed strips", kind: "textarea", rows: 2, help: "Inserted as {removed} when strips were taken out. Placeholder: {count}" },
      { path: "split.cutsSeams", label: "Cuts: visible seams", kind: "textarea", rows: 2 },
      { path: "split.cutsLeaningSeams", label: "Cuts: leaning to seams", kind: "textarea", rows: 2 },
      { path: "split.cutsBetween", label: "Cuts: between", kind: "textarea", rows: 2 },
      { path: "split.cutsLeaningBlended", label: "Cuts: leaning to blended", kind: "textarea", rows: 2 },
      { path: "split.cutsBlended", label: "Cuts: blended into one", kind: "textarea", rows: 2 },
      { path: "split.outputPhoto", label: "Object as: photo (inserted as {output})", kind: "textarea", rows: 3 },
      { path: "split.outputLine", label: "Object as: line drawing (inserted as {output})", kind: "textarea", rows: 3 },
      { path: "split.scaleLabel", label: "Label of the scale over the object", kind: "text" },
      { path: "split.formSculptural", label: "Scale: sculptural (inserted as {form})", kind: "textarea", rows: 2 },
      { path: "split.formLeaningSculptural", label: "Scale: leaning sculptural", kind: "textarea", rows: 2 },
      { path: "split.formBetween", label: "Scale: between (the first object is made here)", kind: "textarea", rows: 2 },
      { path: "split.formLeaningFunctional", label: "Scale: leaning functional", kind: "textarea", rows: 2 },
      { path: "split.formFunctional", label: "Scale: functional", kind: "textarea", rows: 2 },
      { path: "split.shiftText", label: "Text when the scale moves on an object", kind: "textarea", rows: 3, help: "Added to the prompt, with the object on screen sent as image 4. Placeholders: {from} {step} {direction}" },
    ],
  },
  {
    id: "symbolicTransfer",
    title: "Method 4: Symbolic Transfer",
    intro: "The shared screen at /mechanisms/symbolic-transfer. After Sottsass's Yantra di Terracotta: Claude finds each object's everyday function and its symbolic and aesthetic features (each with an idea for how it could live in ceramic). The pair chooses the features to take from each object, then the neutral object (vase, bowl or candlesticks), the place on the scale and the ceramic; Gemini makes each version as one neutral ceramic object. Parameter names: lib/mechanisms/symbolic-transfer.ts.",
    fields: [
      { path: "symbolicTransfer.name", label: "Name", kind: "text" },
      { path: "symbolicTransfer.inspiration", label: "Background inspiration (sent to Claude, not shown)", kind: "textarea", rows: 6 },
      { path: "symbolicTransfer.instruction", label: "Instruction on the start button (finds the meanings)", kind: "text" },
      { path: "symbolicTransfer.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.rules", label: "Rules (one per line; sent to Claude, not shown)", kind: "textarea", rows: 7 },
      { path: "symbolicTransfer.loadingText", label: "Loading: finding the meanings", kind: "text" },
      { path: "symbolicTransfer.chooseText", label: "Hint in the middle before the first version", kind: "text" },
      { path: "symbolicTransfer.needText", label: "Hint: take a feature from each object", kind: "text" },
      { path: "symbolicTransfer.symbolicLabel", label: "Label: symbolic features", kind: "text" },
      { path: "symbolicTransfer.aestheticLabel", label: "Label: aesthetic features", kind: "text" },
      { path: "symbolicTransfer.loadingImage", label: "Loading: making the object", kind: "text" },
      { path: "symbolicTransfer.functionLabel", label: "Label over each object's function", kind: "text" },
      { path: "symbolicTransfer.scaleLabel", label: "Label of the sculptural–functional scale", kind: "text" },
      { path: "symbolicTransfer.model", label: "Claude model", kind: "claudeModel" },
      { path: "symbolicTransfer.effort", label: "Effort", kind: "effort" },
      { path: "symbolicTransfer.system", label: "System prompt: features of both objects", kind: "code", rows: 26, help: "Placeholders: {name} {inspiration} {principle} {rules}. Claude returns for each object: function and features (kind symbolic/aesthetic, label, text shown on hover, ceramic for Gemini)." },
      { path: "symbolicTransfer.userTemplate", label: "Request message", kind: "code", rows: 2, help: "Placeholders: {nameA} {nameB}" },
      { path: "symbolicTransfer.storyText", label: "Added with what the participant told (step A10)", kind: "code", rows: 4, help: "Only in step B3. Placeholders: {name} and {story} (the four questions with the answers; the story in earlier projects). The memory is not sent." },
      { path: "symbolicTransfer.imagePrompt", label: "Gemini prompt: one version", kind: "code", rows: 20, help: "Sent with image 1 = Participant 1's object, image 2 = Participant 2's object, then the inspiration pictures (when on), then the current version (when the neutral object stays the same). Placeholders: {neutral} (one of the three texts below) {nameA} {nameB} {fromA} {fromB} (one line per chosen feature) {ceramic} {form} {references} {previous}" },
      { path: "symbolicTransfer.nothingText", label: "When nothing was taken from an object (inserted as {fromA} / {fromB})", kind: "text" },
      { path: "symbolicTransfer.sendInspiration", label: "Send pictures from mechanisms/Yantra di Terracotta to Gemini", kind: "checkbox", help: "Up to 3 of the larger pictures, as a reference for the spirit only." },
      { path: "symbolicTransfer.referencesText", label: "Text for the inspiration pictures (inserted as {references})", kind: "textarea", rows: 3, help: "Placeholder: {images} (e.g. “Images 3 to 5”)" },
      { path: "symbolicTransfer.previousText", label: "Text for the current version (inserted as {previous})", kind: "textarea", rows: 3, help: "Placeholder: {changes}" },
      { path: "symbolicTransfer.neutralVase", label: "Neutral object: vase (inserted as {neutral})", kind: "text" },
      { path: "symbolicTransfer.neutralBowl", label: "Neutral object: bowl", kind: "text" },
      { path: "symbolicTransfer.neutralCandlesticks", label: "Neutral object: candlesticks", kind: "text" },
      { path: "symbolicTransfer.ceramicWhite", label: "Ceramic: matte white (inserted as {ceramic})", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.ceramicTerracotta", label: "Ceramic: terracotta", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.ceramicRed", label: "Ceramic: red glaze", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.ceramicBlue", label: "Ceramic: blue glaze", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.ceramicBlack", label: "Ceramic: black glaze", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.formSculptural", label: "Scale: sculptural (inserted as {form})", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.formLeaningSculptural", label: "Scale: leaning sculptural", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.formBetween", label: "Scale: between (the default)", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.formLeaningFunctional", label: "Scale: leaning functional", kind: "textarea", rows: 2 },
      { path: "symbolicTransfer.formFunctional", label: "Scale: functional", kind: "textarea", rows: 2 },
    ],
  },
  {
    id: "negotiation",
    title: "Method 5: Negotiation",
    intro: "The shared screen at /mechanisms/negotiation. Every slider is one quality (form, colour, material, making, use, users, placement, meaning), from Participant 2's object on the left to Participant 1's on the right, starting in the middle. Claude describes where each object stands on every quality (not shown; sent to Gemini); the pair can add up to 3 qualities of their own. Gemini draws each version from the balance. The fixed qualities: lib/mechanisms/negotiation.ts.",
    fields: [
      { path: "negotiation.name", label: "Name", kind: "text" },
      { path: "negotiation.instruction", label: "Instruction on the start button", kind: "text" },
      { path: "negotiation.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "negotiation.rules", label: "Rules (one per line; sent to Claude, not shown)", kind: "textarea", rows: 4 },
      { path: "negotiation.loadingText", label: "Loading: describing the qualities", kind: "text" },
      { path: "negotiation.chooseText", label: "Hint in the middle before the first version", kind: "textarea", rows: 2 },
      { path: "negotiation.loadingImage", label: "Loading: drawing a version", kind: "text" },
      { path: "negotiation.resetAllButton", label: "Button: every slider back to the middle", kind: "text" },
      { path: "negotiation.addPlaceholder", label: "Placeholder: add a quality", kind: "text" },
      { path: "negotiation.addButton", label: "Button: add a slider", kind: "text" },
      { path: "negotiation.addingText", label: "Loading: adding a slider", kind: "text" },
      { path: "negotiation.oneChange", label: "One adjustment at a time after the first version", kind: "checkbox", help: "When on, once one slider changes (or one is added or removed), the others wait until the next version is generated or the change is reset." },
      { path: "negotiation.oneChangeText", label: "Hint while an adjustment waits", kind: "text" },
      { path: "negotiation.model", label: "Claude model", kind: "claudeModel" },
      { path: "negotiation.effort", label: "Effort", kind: "effort" },
      { path: "negotiation.system", label: "System prompt (shared by both requests)", kind: "code", rows: 18, help: "Placeholders: {name} {principle} {rules} {axes} (the fixed qualities, one per line)" },
      { path: "negotiation.userTemplate", label: "Request: where both objects stand on the fixed qualities", kind: "code", rows: 7, help: "Placeholders: {nameA} {nameB}. Claude returns, per quality, a label (shown at the slider's end) and a detail (sent to Gemini) for each object." },
      { path: "negotiation.axisTemplate", label: "Request: a quality the participants add", kind: "code", rows: 7, help: "Placeholders: {quality} {nameA} {nameB}" },
      { path: "negotiation.imagePrompt", label: "Gemini prompt: one version", kind: "code", rows: 14, help: "Sent with image 1 = Participant 1's object, image 2 = Participant 2's object, then the current version. Placeholders: {nameA} {nameB} {balance} (one line per quality) {previous}" },
      { path: "negotiation.balance0", label: "Slider stop: all Participant 2's object (left)", kind: "textarea", rows: 2, help: "Placeholders: {nameA} {nameB} {poleA} {poleB}" },
      { path: "negotiation.balance1", label: "Slider stop: leaning to Participant 2's object", kind: "textarea", rows: 2 },
      { path: "negotiation.balance2", label: "Slider stop: even (the start)", kind: "textarea", rows: 2 },
      { path: "negotiation.balance3", label: "Slider stop: leaning to Participant 1's object", kind: "textarea", rows: 2 },
      { path: "negotiation.balance4", label: "Slider stop: all Participant 1's object (right)", kind: "textarea", rows: 2 },
      { path: "negotiation.previousText", label: "Text for the current version (inserted as {previous})", kind: "textarea", rows: 3, help: "Placeholder: {changes}" },
    ],
  },
  {
    id: "plusMinus",
    title: "Method 6: Plus and Minus",
    intro: "The shared screen at /mechanisms/plus-and-minus. After Munari and Belgrano's game Più e meno: Claude finds 3–5 parts in each object and Gemini draws each one flat, like a print. This happens once per object: the result is kept in mechanisms/layers/<object>/ (delete that folder to make the parts again). The parts lie on see-through sheets beside a shared pile; so does a sheet with the complete object. The pair drags copies of the sheets in, as many as they like, turns and resizes them, changes their order and takes them out. “Make it an object” sends the pile to Gemini.",
    fields: [
      { path: "plusMinus.name", label: "Name", kind: "text" },
      { path: "plusMinus.instruction", label: "Instruction on the start button", kind: "text" },
      { path: "plusMinus.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "plusMinus.loadingText", label: "Loading: making the sheets", kind: "text" },
      { path: "plusMinus.emptyText", label: "Text in the middle while the pile is empty", kind: "text" },
      { path: "plusMinus.clickHint", label: "Hint under the pile", kind: "text" },
      { path: "plusMinus.needText", label: "Hint: a sheet from each object is needed", kind: "text" },
      { path: "plusMinus.fullText", label: "Hint: the pile is full (20 sheets)", kind: "text" },
      { path: "plusMinus.clearButton", label: "Button: clear the pile", kind: "text" },
      { path: "plusMinus.restoreButton", label: "Button: bring the cleared pile back", kind: "text" },
      { path: "plusMinus.opacity", label: "How opaque the parts are (%)", kind: "number", min: 20, max: 100, help: "20–100. 100 = not see-through. The sheets on screen and the picture sent to Gemini both use it." },
      { path: "plusMinus.objectButton", label: "Button: turn the pile into an object", kind: "text" },
      { path: "plusMinus.objectLoadingText", label: "Loading: making the object", kind: "text" },
      { path: "plusMinus.keepButton", label: "Button: keep the object", kind: "text" },
      { path: "plusMinus.againButton", label: "Button: again", kind: "text" },
      { path: "plusMinus.backButton", label: "Button: back to the layers", kind: "text" },
      { path: "plusMinus.useQuestion", label: "Question before a functional object is made", kind: "text" },
      { path: "plusMinus.usesLoading", label: "Loading: ideas for a use", kind: "text" },
      { path: "plusMinus.usePlaceholder", label: "Placeholder: write your own use", kind: "text" },
      { path: "plusMinus.useOwnButton", label: "Button: use what was written", kind: "text" },
      { path: "plusMinus.surpriseButton", label: "Button: leave the use to Gemini", kind: "text" },
      { path: "plusMinus.model", label: "Claude model", kind: "claudeModel" },
      { path: "plusMinus.effort", label: "Effort", kind: "effort" },
      { path: "plusMinus.partsSystem", label: "System prompt: parts of one object", kind: "code", rows: 14, help: "Placeholder: {name}. Claude returns for each part: name, look (for Gemini) and size (relative to the object)." },
      { path: "plusMinus.partPrompt", label: "Gemini prompt: one flat part", kind: "code", rows: 8, help: "Sent with the object's cutout. Placeholders: {objectName} {part} {look}" },
      { path: "plusMinus.objectPrompt", label: "Gemini prompt: the pile becomes one object", kind: "code", rows: 16, help: "Sent with image 1 = the pile, then each different sheet in it once, from top to bottom. A whole object is sent only when its sheet is in the pile, so that what was left out stays out. Placeholders: {nameA} {nameB} {layers} (top to bottom) {counts} (how many of each) {form} (one of the five texts below)" },
      { path: "plusMinus.usesSystem", label: "System prompt: three ideas for a use", kind: "code", rows: 14, help: "Sent with a picture of the pile and the list of its layers. Placeholders: {nameA} {nameB}. Claude returns three short phrases, once per pile." },
      { path: "plusMinus.useText", label: "Text for the chosen use", kind: "textarea", rows: 2, help: "Added to scale texts 4 and 5 when the pair chose or wrote a use. Placeholder: {use}" },
      { path: "plusMinus.scaleLabel", label: "Label of the scale over the object", kind: "text" },
      { path: "plusMinus.formSculptural", label: "Scale: sculptural (inserted as {form})", kind: "textarea", rows: 2 },
      { path: "plusMinus.formLeaningSculptural", label: "Scale: leaning sculptural", kind: "textarea", rows: 2 },
      { path: "plusMinus.formBetween", label: "Scale: between (the first object is made here)", kind: "textarea", rows: 2 },
      { path: "plusMinus.formLeaningFunctional", label: "Scale: leaning functional", kind: "textarea", rows: 2 },
      { path: "plusMinus.formFunctional", label: "Scale: functional", kind: "textarea", rows: 2 },
    ],
  },
  {
    id: "sideBySide",
    title: "Method 7: Side by Side",
    intro: "The shared screen at /mechanisms/side-by-side. After Castiglioni's ready-mades: Claude designs three ways to join the two objects and Gemini draws them. The pair picks one, or writes a use of their own (up to 3), and develops its use with five controls Claude prepares for that object, in 3 rounds for the whole work. Only what succeeds is counted.",
    fields: [
      { path: "sideBySide.name", label: "Name", kind: "text" },
      { path: "sideBySide.instruction", label: "Instruction on the start button", kind: "text" },
      { path: "sideBySide.principle", label: "Design principle (shown at the top; also {principle} in the prompts)", kind: "textarea", rows: 2 },
      { path: "sideBySide.loadingText", label: "Loading: designing the alternatives", kind: "text" },
      { path: "sideBySide.loadingImage", label: "Loading: drawing an object", kind: "text" },
      { path: "sideBySide.chooseText", label: "Explanation over the alternatives", kind: "textarea", rows: 3 },
      { path: "sideBySide.extendLabel", label: "Label of alternatives 1 and 2", kind: "text", help: "Placeholders: {name} {other}" },
      { path: "sideBySide.newLabel", label: "Label of alternative 3", kind: "text" },
      { path: "sideBySide.ownLabel", label: "Label of the pair's own alternatives", kind: "text" },
      { path: "sideBySide.ownPlaceholder", label: "Placeholder: write a use", kind: "text" },
      { path: "sideBySide.ownButton", label: "Button: make an object for the written use", kind: "text" },
      { path: "sideBySide.ownCount", label: "Counter of the pair's own uses", kind: "text", help: "Placeholders: {n} {max}" },
      { path: "sideBySide.addedLabel", label: "Label before added parts", kind: "text" },
      { path: "sideBySide.allButton", label: "Button: back to the alternatives", kind: "text" },
      { path: "sideBySide.dialsLoading", label: "Loading: preparing the controls", kind: "text" },
      { path: "sideBySide.updateButton", label: "Button: update the object", kind: "text" },
      { path: "sideBySide.updatingText", label: "Loading: updating the object", kind: "text" },
      { path: "sideBySide.roundText", label: "Round counter", kind: "text", help: "Placeholders: {n} {max}" },
      { path: "sideBySide.redrawButton", label: "Button: draw the same object again (not a round)", kind: "text" },
      { path: "sideBySide.approveHint", label: "Explanation over the approve button", kind: "textarea", rows: 2 },
      { path: "sideBySide.roundsDoneText", label: "Text when all rounds are used", kind: "textarea", rows: 2 },
      { path: "sideBySide.approveButton", label: "Button: approve the final object", kind: "text" },
      { path: "sideBySide.nameHint", label: "Hint under the name field", kind: "text", help: "Placeholder: {name} (the title Claude gave it)" },
      { path: "sideBySide.model", label: "Claude model", kind: "claudeModel" },
      { path: "sideBySide.effort", label: "Effort (designing and updating)", kind: "effort" },
      { path: "sideBySide.inspiration", label: "Inspiration (inserted as {inspiration})", kind: "textarea", rows: 8 },
      { path: "sideBySide.rules", label: "Rules for every design (inserted as {rules})", kind: "code", rows: 12, help: "Placeholders: {nameA} {nameB}" },
      { path: "sideBySide.planSystem", label: "System prompt: three alternatives", kind: "code", rows: 18, help: "Placeholders: {inspiration} {principle} {rules} {nameA} {nameB}" },
      { path: "sideBySide.ownSystem", label: "System prompt: an alternative for the pair's own use", kind: "code", rows: 16, help: "Sent with what they wrote. Same placeholders." },
      { path: "sideBySide.dialsSystem", label: "System prompt: the five controls", kind: "code", rows: 14, help: "Sent with the object's picture and description. Placeholders: {nameA} {nameB}" },
      { path: "sideBySide.updateSystem", label: "System prompt: update after a round", kind: "code", rows: 16, help: "Sent with both objects, the current object and the changes. Same placeholders as the first prompt." },
      { path: "sideBySide.imagePrompt", label: "Gemini prompt: draw an object", kind: "code", rows: 14, help: "Sent with photo 1 = object A, photo 2 = object B, and photo 3 = the previous version when it is an update. Placeholders: {nameA} {nameB} {use} {joint} {added} {idea} {previous} {fix} {cardA} {cardB} (what each object does, where, and its materials)" },
      { path: "sideBySide.openSystem", label: "System prompt: the card of an object", kind: "code", rows: 8, help: "Once per object: what it does, which part does it and where, and its materials. This goes to every design, drawing and check. Soft objects are drawn laid open, and that picture is sent to Gemini instead of the photo, so that cloth can hang, fold or stretch. Kept in mechanisms/open/ (delete an object's two files to make them again). Placeholder: {name}" },
      { path: "sideBySide.openPrompt", label: "Gemini prompt: a soft object laid open", kind: "code", rows: 7, help: "Placeholders: {name} {open}" },
      { path: "sideBySide.checkSystem", label: "System prompt: check each picture", kind: "code", rows: 14, help: "Claude gets the picture and its design. When ok is false, Gemini draws once more, with the problem in the prompt. Placeholders: {nameA} {nameB} {rules}" },
      { path: "sideBySide.compareSystem", label: "System prompt: choose between two drawings", kind: "code", rows: 6, help: "After a second drawing. The pair sees the better one. Placeholders: {nameA} {nameB}" },
      { path: "sideBySide.fixText", label: "Text for drawing again (inserted as {fix})", kind: "textarea", rows: 2, help: "Placeholder: {problem}" },
      { path: "sideBySide.previousText", label: "Text for an update (inserted as {previous})", kind: "textarea", rows: 4, help: "Placeholder: {changes}" },
    ],
  },
  {
    id: "grid",
    title: "Method 8: Flip and combine",
    intro: "The shared screen at /mechanisms/grid. A development of Split: Participant 2's object lies over Participant 1's on the same square, under a grid of vertical, horizontal or diagonal strips, or squares. Clicking or dragging over the grid turns its pieces over and reveals the hidden object. The pair sets the kind of grid, its density, colour or black and white, and whether the lines of the grid show. Gemini can turn the result into one object. Parameter names: lib/mechanisms/grid.ts.",
    fields: [
      { path: "grid.name", label: "Name", kind: "text" },
      { path: "grid.instruction", label: "Instruction on the start button", kind: "text" },
      { path: "grid.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "grid.rules", label: "Rules (one per line; not shown on the screen)", kind: "textarea", rows: 4 },
      { path: "grid.clickHint", label: "Hint on the grid", kind: "text" },
      { path: "grid.linesLabel", label: "Switch: grid lines on or off", kind: "text" },
      { path: "grid.randomButton", label: "Button: reveal at random", kind: "text" },
      { path: "grid.swapButton", label: "Button: turn everything over", kind: "text" },
      { path: "grid.coverButton", label: "Button: cover everything", kind: "text" },
      { path: "grid.captureButton", label: "Button: capture", kind: "text" },
      { path: "grid.objectButton", label: "Button: turn the grid into an object", kind: "text" },
      { path: "grid.objectLoadingText", label: "Loading: making the object", kind: "text" },
      { path: "grid.keepButton", label: "Button: keep the object", kind: "text" },
      { path: "grid.againButton", label: "Button: again", kind: "text" },
      { path: "grid.backButton", label: "Button: back to the grid", kind: "text" },
      { path: "grid.objectPrompt", label: "Gemini prompt: the grid becomes one object", kind: "code", rows: 18, help: "Sent with image 1 = the square as revealed (without lines), image 2 = Participant 1's object, image 3 = Participant 2's object (in black and white when the square is). Placeholders: {nameA} {nameB} {grid} (e.g. “8 vertical strips”) {cells} (what the pieces show) {cuts} {form} {output}" },
      { path: "grid.cutsSeams", label: "Cuts: visible seams (inserted as {cuts})", kind: "textarea", rows: 2 },
      { path: "grid.cutsLeaningSeams", label: "Cuts: leaning to seams", kind: "textarea", rows: 2 },
      { path: "grid.cutsBetween", label: "Cuts: between", kind: "textarea", rows: 2 },
      { path: "grid.cutsLeaningBlended", label: "Cuts: leaning to blended", kind: "textarea", rows: 2 },
      { path: "grid.cutsBlended", label: "Cuts: blended into one", kind: "textarea", rows: 2 },
      { path: "grid.outputColour", label: "Object in colour (inserted as {output})", kind: "textarea", rows: 3 },
      { path: "grid.outputBlackWhite", label: "Object in black and white (inserted as {output})", kind: "textarea", rows: 3 },
      { path: "grid.scaleLabel", label: "Label of the scale over the object", kind: "text" },
      { path: "grid.formSculptural", label: "Scale: sculptural (inserted as {form})", kind: "textarea", rows: 2 },
      { path: "grid.formLeaningSculptural", label: "Scale: leaning sculptural", kind: "textarea", rows: 2 },
      { path: "grid.formBetween", label: "Scale: between (the first object is made here)", kind: "textarea", rows: 2 },
      { path: "grid.formLeaningFunctional", label: "Scale: leaning functional", kind: "textarea", rows: 2 },
      { path: "grid.formFunctional", label: "Scale: functional", kind: "textarea", rows: 2 },
      { path: "grid.shiftText", label: "Text when the scale moves on an object", kind: "textarea", rows: 3, help: "Added to the prompt, with the object on screen sent as image 4. Placeholders: {from} {step} {direction}" },
    ],
  },
  {
    id: "mechanisms",
    title: "Methods: shared",
    intro: "Texts on the mechanism screens, and how gallery pictures are turned into transparent cutouts (mechanisms/objects/).",
    fields: [
      {
        path: "mechanisms.isolatePrompt",
        label: "Cutout: Gemini prompt",
        kind: "code",
        rows: 6,
        help: "Gemini redraws the object alone on a flat green (or magenta) background, which is then made transparent. Placeholder: {name}",
      },
      { path: "mechanisms.loadingPlan", label: "Loading: planning", kind: "text" },
      { path: "mechanisms.loadingImage", label: "Loading: image", kind: "text" },
      { path: "mechanisms.chooseText", label: "Alternatives: text", kind: "textarea", rows: 2 },
      { path: "mechanisms.chooseButton", label: "Button: choose", kind: "text" },
      { path: "mechanisms.generateButton", label: "Button: generate version", kind: "text" },
      { path: "mechanisms.saveButton", label: "Button: approve the object", kind: "text" },
      { path: "mechanisms.savedText", label: "After saving", kind: "textarea", rows: 2 },
      { path: "mechanisms.menuTitle", label: "Menu title", kind: "text" },
      { path: "mechanisms.nameHint", label: "Saving: hint under the name field", kind: "text" },
      { path: "mechanisms.savingText", label: "Saving: while it is saved", kind: "text" },
      { path: "mechanisms.nameLabel", label: "Saving: name field label", kind: "text" },
      { path: "mechanisms.saveConfirmButton", label: "Saving: confirm button", kind: "text" },
    ],
  },
  {
    id: "questions",
    title: "Questions",
    intro: "Step 2. Claude sees both photos and descriptions and writes the questions that connect the two objects.",
    fields: [
      {
        path: "questions.model",
        label: "Claude model",
        kind: "claudeModel",
        help: "Each Claude task has its own model choice, so you can, for example, use Sonnet here and Opus for the hybrid concept.",
      },
      {
        path: "questions.effort",
        label: "Effort",
        kind: "effort",
        help: "How hard Claude thinks. Higher is slower and costs more. 'default' sends nothing (needed for older models such as Haiku 4.5).",
      },
      { path: "questions.count", label: "Number of questions", kind: "number", help: "1–12" },
      {
        path: "questions.system",
        label: "System prompt",
        kind: "code",
        rows: 14,
        help: "Claude's role and rules for writing questions. Each question is returned with: who it is for (A, B or both), a theme, the question, and suggested answers.",
      },
      {
        path: "questions.userTemplate",
        label: "Request message",
        kind: "code",
        rows: 3,
        help: "Sent after the two objects. Placeholders: {count} {nameA} {nameB}",
      },
    ],
  },
  {
    id: "hybrid",
    title: "Hybrid concept",
    intro: "Step 3a. Claude reads the objects and all answers and returns a title, a concept text, and a prompt for the image model.",
    fields: [
      { path: "hybrid.model", label: "Claude model", kind: "claudeModel", help: "Can differ from the questions model." },
      { path: "hybrid.effort", label: "Effort", kind: "effort" },
      {
        path: "hybrid.system",
        label: "System prompt",
        kind: "code",
        rows: 14,
        help: "Rules for the hybrid. It must return: title, concept, image_prompt (the image_prompt is what the image model receives).",
      },
      {
        path: "hybrid.userTemplate",
        label: "Request message",
        kind: "code",
        rows: 3,
        help: "Sent after the two objects. Placeholders: {transcript} {nameA} {nameB}",
      },
      {
        path: "hybrid.transcriptItemTemplate",
        label: "Transcript: one question",
        kind: "code",
        rows: 3,
        help: "How each question and its answers are written into {transcript}. Placeholders: {n} {to} {question} {answers}",
      },
      { path: "hybrid.noAnswerText", label: "Text for an empty answer", kind: "text" },
    ],
  },
  {
    id: "image",
    title: "Image",
    intro: "Step 3b. Gemini generates the hybrid image.",
    fields: [
      {
        path: "image.model",
        label: "Gemini image model",
        kind: "geminiModel",
        help: "Leave empty to use GEMINI_IMAGE_MODEL from .env.local (or gemini-2.5-flash-image).",
      },
      {
        path: "image.promptTemplate",
        label: "Image prompt",
        kind: "code",
        rows: 6,
        help: "The full text sent to Gemini. Placeholders: {image_prompt} {title} {concept}",
      },
      {
        path: "image.sendPhotos",
        label: "Send both participants' photos to Gemini",
        kind: "checkbox",
        help: "On: Gemini blends the real photos. Off: it draws only from the text.",
      },
      { path: "image.aspectRatio", label: "Aspect ratio", kind: "aspect", help: "Empty = the model decides." },
    ],
  },
  {
    id: "shared",
    title: "Object description",
    intro: "How each participant's object is introduced to Claude (used in both Claude steps, followed by the photo).",
    fields: [
      {
        path: "shared.objectTemplate",
        label: "Object template",
        kind: "code",
        rows: 3,
        help: "Placeholders: {id} (A or B) {name} {desc}",
      },
    ],
  },
  {
    id: "ui",
    title: "Interface texts",
    intro: "Every text participants see on the tool page.",
    fields: [
      { path: "ui.titleStart", label: "Title", kind: "text" },
      { path: "ui.titleAccent", label: "Title (colored part)", kind: "text" },
      { path: "ui.steps.0", label: "Step 1 name", kind: "text" },
      { path: "ui.steps.1", label: "Step 2 name", kind: "text" },
      { path: "ui.steps.2", label: "Step 3 name", kind: "text" },
      { path: "ui.participantLabel", label: "Participant label", kind: "text", help: "Shown as “<label> A” / “<label> B”." },
      { path: "ui.nameLabel", label: "Name field label", kind: "text" },
      { path: "ui.namePlaceholder", label: "Name field placeholder", kind: "text" },
      { path: "ui.objectLabel", label: "Object field label", kind: "text" },
      { path: "ui.objectPlaceholder", label: "Object field placeholder", kind: "textarea", rows: 3 },
      { path: "ui.dropHint", label: "Picture area: main text", kind: "text" },
      { path: "ui.dropSubhint", label: "Picture area: small text", kind: "text" },
      { path: "ui.readyLabel", label: "Ready checkbox", kind: "text" },
      { path: "ui.exploreButton", label: "Button: go to questions", kind: "text" },
      { path: "ui.answerPlaceholder", label: "Answer placeholder", kind: "text" },
      { path: "ui.newQuestionsButton", label: "Button: new questions", kind: "text" },
      { path: "ui.generateButton", label: "Button: generate hybrid", kind: "text" },
      { path: "ui.anotherVersionButton", label: "Button: another version", kind: "text" },
      { path: "ui.loadingQuestions", label: "Loading: questions", kind: "text" },
      { path: "ui.loadingConcept", label: "Loading: concept", kind: "text" },
      { path: "ui.loadingImage", label: "Loading: image", kind: "text" },
    ],
  },
];

const getPath = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], obj);

function setPath<T>(obj: T, path: string, value: unknown): T {
  const copy = structuredClone(obj);
  const keys = path.split(".");
  let o = copy as Record<string, unknown>;
  keys.slice(0, -1).forEach((k) => (o = o[k] as Record<string, unknown>));
  o[keys.at(-1)!] = value;
  return copy;
}

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [models, setModels] = useState<{ claude: { id: string; name: string }[]; gemini: string[] }>({
    claude: [],
    gemini: [],
  });
  const [tab, setTab] = useState("projects");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const headers = useCallback(
    (): Record<string, string> => ({ "content-type": "application/json", "x-admin-password": password }),
    [password],
  );

  const load = useCallback(async () => {
    const r = await fetch("/api/settings", { headers: headers() });
    if (r.status === 401) {
      setNeedPassword(true);
      if (password) setMsg({ kind: "err", text: "Wrong password." });
      return;
    }
    const s = mergeSettings(await r.json());
    setNeedPassword(false);
    setMsg(null);
    setSaved(s);
    setDraft(s);
    fetch("/api/models", { headers: headers() })
      .then((r) => r.json())
      .then((m) => m.claude && setModels(m))
      .catch(() => {});
  }, [headers, password]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const r = await fetch("/api/settings", { method: "PUT", headers: headers(), body: JSON.stringify(draft) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      const s = mergeSettings(j);
      setSaved(s);
      setDraft(s);
      setMsg({ kind: "ok", text: "Saved. The tool uses the new settings from the next request." });
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  function exportJson() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    a.download = "mediating-hybrids-settings.json";
    a.click();
  }

  async function importJson(file: File) {
    try {
      setDraft(mergeSettings(JSON.parse(await file.text())));
      setMsg({ kind: "ok", text: `Loaded ${file.name}. Review it, then press Save.` });
    } catch {
      setMsg({ kind: "err", text: "That file is not valid settings JSON." });
    }
  }

  if (needPassword) {
    return (
      <main className="admin-login">
        <h1>Settings</h1>
        <p>Enter the admin password (ADMIN_PASSWORD in .env.local).</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
        >
          <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="primary" type="submit">Open</button>
        </form>
        {msg && <div className={msg.kind === "err" ? "error" : "okmsg"}>{msg.text}</div>}
      </main>
    );
  }

  if (!draft || !saved) return <main className="loading"><div className="spinner" /></main>;

  const section = SECTIONS.find((s) => s.id === tab)!;
  const changedIn = (s: SectionDef) => s.fields.some((f) => getPath(draft, f.path) !== getPath(saved, f.path));

  return (
    <div className="admin">
      <header>
        <h1>
          {draft.ui.titleStart} <span>{draft.ui.titleAccent}</span> · Settings
        </h1>
        <div className="row">
          <a className="ghost" href="/hybrid" target="_blank" rel="noreferrer">Hybrid tool ↗</a>
          <button className="ghost" onClick={exportJson}>Export</button>
          <button className="ghost" onClick={() => fileRef.current?.click()}>Import</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importJson(f);
              e.target.value = "";
            }}
          />
          <button className="ghost" disabled={!dirty} onClick={() => setDraft(saved)}>Discard changes</button>
          <button className="primary" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving…" : dirty ? "Save" : "Saved"}
          </button>
        </div>
      </header>

      <div className="admin-body">
        <nav>
          {SECTIONS.map((s) => (
            <button key={s.id} className={tab === s.id ? "on" : ""} onClick={() => setTab(s.id)}>
              {s.title}
              {changedIn(s) && <span className="dot" title="Unsaved changes" />}
            </button>
          ))}
          <hr />
          <button
            className="danger"
            onClick={() => {
              if (confirm("Reset ALL settings to the defaults? (Nothing is saved until you press Save.)"))
                setDraft(structuredClone(DEFAULT_SETTINGS));
            }}
          >
            Reset everything to defaults
          </button>
        </nav>

        <section className="admin-main">
          {msg && <div className={msg.kind === "err" ? "error" : "okmsg"}>{msg.text}</div>}
          <h2>{section.title}</h2>
          <p className="intro">{section.intro}</p>

          {section.id === "projects" && <ProjectsPanel headers={headers} />}

          {section.fields.map((f) => {
            const value = getPath(draft, f.path);
            const def = getPath(DEFAULT_SETTINGS, f.path);
            const changed = value !== getPath(saved, f.path);
            const set = (v: unknown) => setDraft((d) => setPath(d!, f.path, v));
            return (
              <div className={`field ${changed ? "changed" : ""}`} key={f.path}>
                <div className="field-head">
                  <label htmlFor={f.path}>{f.label}</label>
                  {value !== def && (
                    <button className="link" onClick={() => set(def)}>Reset to default</button>
                  )}
                </div>
                <FieldInput f={f} value={value} set={set} models={models} />
                {f.help && <small>{f.help}</small>}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

function FieldInput({
  f,
  value,
  set,
  models,
}: {
  f: FieldDef;
  value: unknown;
  set: (v: unknown) => void;
  models: { claude: { id: string; name: string }[]; gemini: string[] };
}) {
  switch (f.kind) {
    case "textarea":
    case "code":
      return (
        <textarea
          id={f.path}
          className={f.kind === "code" ? "code" : ""}
          rows={f.rows ?? 4}
          dir={f.kind === "textarea" ? "auto" : undefined}
          value={String(value)}
          onChange={(e) => set(e.target.value)}
        />
      );
    case "number":
      return (
        <input id={f.path} type="number" min={f.min ?? 1} max={f.max ?? 12} value={Number(value)} onChange={(e) => set(Number(e.target.value))} />
      );
    case "range":
      return (
        <label className="check">
          <input id={f.path} type="range" min={f.min ?? 1} max={f.max ?? 12} value={Number(value)} onChange={(e) => set(Number(e.target.value))} /> {Number(value)}
        </label>
      );
    case "checkbox":
      return (
        <label className="check">
          <input id={f.path} type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} /> On
        </label>
      );
    case "effort":
      return (
        <select id={f.path} value={String(value)} onChange={(e) => set(e.target.value)}>
          {EFFORTS.map((x) => <option key={x}>{x}</option>)}
        </select>
      );
    case "aspect":
      return (
        <select id={f.path} value={String(value)} onChange={(e) => set(e.target.value)}>
          {ASPECTS.map((x) => <option key={x} value={x}>{x || "(model default)"}</option>)}
        </select>
      );
    case "claudeModel": {
      const ids = new Set(CLAUDE_PRESETS.map((p) => p.id));
      const others = models.claude.filter((m) => !ids.has(m.id));
      const known = ids.has(String(value)) || others.some((m) => m.id === value);
      return (
        <>
          <select
            id={f.path}
            value={known ? String(value) : "__custom"}
            onChange={(e) => set(e.target.value === "__custom" ? "" : e.target.value)}
          >
            <optgroup label="Recommended">
              {CLAUDE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </optgroup>
            {others.length > 0 && (
              <optgroup label="Other models on your account">
                {others.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.id})</option>
                ))}
              </optgroup>
            )}
            <option value="__custom">Custom model id…</option>
          </select>
          {!known && (
            <input
              style={{ marginTop: 8 }}
              value={String(value)}
              placeholder="e.g. claude-sonnet-5"
              onChange={(e) => set(e.target.value)}
            />
          )}
        </>
      );
    }
    case "geminiModel": {
      const listId = `${f.kind}-list`;
      return (
        <>
          <input id={f.path} list={listId} value={String(value)} onChange={(e) => set(e.target.value)} placeholder="model id" />
          <datalist id={listId}>
            {models.gemini.map((m) => <option key={m} value={m} />)}
          </datalist>
        </>
      );
    }
    default:
      return <input id={f.path} value={String(value)} onChange={(e) => set(e.target.value)} />;
  }
}
