/* Runs the screens. Message text is only ever added as plain text, never as
 * HTML or a link, and the message is never saved or sent. */
(function () {
  "use strict";
  const { checkMessage, checkCall, highlight } = window.ScamChecker;
  const $ = (id) => document.getElementById(id);

  // el("p", { class: "note" }, "text", childNode, ...)
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (key === "onclick") node.addEventListener("click", value);
      else if (value !== undefined && value !== false) node.setAttribute(key, value);
    }
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }

  /* ---------- Moving between screens ---------- */

  const VIEWS = { check: "Check", result: "Result", help: "Get help", practice: "Practice" };
  let hasResult = false;

  function show(focus) {
    let name = location.hash.slice(1);
    if (name === "main") return;
    if (!VIEWS[name] || (name === "result" && !hasResult)) name = "check";
    for (const view of Object.keys(VIEWS)) $(`view-${view}`).hidden = view !== name;
    document.querySelectorAll("nav a").forEach((a) => {
      const current = a.hash === `#${name}` || (name === "result" && a.hash === "#check");
      if (current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = name === "check" ? "Is This a Scam?" : `${VIEWS[name]} | Is This a Scam?`;
    if (name === "practice" && !practice.started) startPractice();
    if (focus) {
      window.scrollTo(0, 0);
      const heading = $(`view-${name}`).querySelector("h1");
      if (heading) heading.focus({ preventScroll: true });
    }
  }
  function go(name) {
    if (location.hash === `#${name}`) show(true); else location.hash = name;
  }

  /* ---------- Check ---------- */

  function setMode(mode) {
    const call = mode === "call";
    $("mode-call").setAttribute("aria-pressed", call);
    $("mode-message").setAttribute("aria-pressed", !call);
    $("call-form").hidden = !call;
    $("message-form").hidden = call;
    $("check-title").textContent = call ? "Got a strange call?" : "Got a strange message?";
    $("check-lead").textContent = call ? "Answer a few questions to see the warning signs. Your answers stay on your device." : "Paste it or add a screenshot to see the warning signs. It stays on your device.";
  }

  function messageError(text) {
    $("message-error").textContent = text;
    if (text) $("message").setAttribute("aria-invalid", "true"); else $("message").removeAttribute("aria-invalid");
  }

  const EXAMPLES = window.PRACTICE.filter((p) => p.scam);
  let nextExample = 0;

  $("mode-message").addEventListener("click", () => setMode("message"));
  $("mode-call").addEventListener("click", () => setMode("call"));
  $("message").addEventListener("input", () => messageError(""));
  $("example").addEventListener("click", () => {
    $("message").value = EXAMPLES[nextExample++ % EXAMPLES.length].text;
    messageError("");
    $("message").focus();
  });
  $("message-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (reading) { messageError("Still reading your picture. Give it a moment."); return; }
    const text = $("message").value.trim();
    if (!/[\p{L}\d]/u.test(text)) {
      messageError("Paste or type the message first.");
      $("message").focus();
      return;
    }
    showResult(checkMessage(text), "message");
  });

  window.ScamRules.CALL_QUESTIONS.forEach((q) => {
    const answers = el("div", { class: "answers" });
    [["yes", "Yes"], ["no", "No"], ["unsure", "Not sure"]].forEach(([value, label]) =>
      answers.append(el("label", null, el("input", { type: "radio", name: q.id, value }), label)));
    $("questions").append(el("fieldset", null, el("legend", null, q.ask), answers));
  });
  $("call-form").addEventListener("change", () => { $("call-error").textContent = ""; });
  $("call-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const answers = Object.fromEntries(new FormData($("call-form")));
    const result = checkCall(answers);
    const missing = window.ScamRules.CALL_QUESTIONS.find((q) => !answers[q.id]);
    // One serious "yes" is enough. Don't make someone in a hurry finish the list.
    if (missing && result.level !== "strong") {
      $("call-error").textContent = "Please answer every question. “Not sure” is fine.";
      $("call-form").querySelector(`[name="${missing.id}"]`).focus();
      return;
    }
    result.unsure = Object.values(answers).includes("unsure");
    showResult(result, "call");
  });

  /* ---------- Screenshots ---------- */

  const PICTURE_PROBLEMS = {
    "bad-picture": "This picture couldn't be opened. Try a PNG or JPG screenshot.",
    "missing-reader": "Screenshot reading isn't available because the “reader” folder is missing. You can still type or paste the message."
  };
  let pictureJob = 0; // Goes up with each picture, so a removed one can't fill the box later.
  let reading = false;

  function pictureStatus(text, problem) {
    $("picture-status").textContent = text;
    $("picture-status").classList.toggle("problem", !!problem);
  }

  function removePicture() {
    pictureJob++;
    reading = false;
    if ($("picture-image").src) URL.revokeObjectURL($("picture-image").src);
    $("picture-image").removeAttribute("src");
    $("picture").hidden = true;
    $("picture-file").value = "";
    pictureStatus("");
  }

  async function addPicture(file) {
    removePicture();
    messageError("");
    if (!file.type.startsWith("image/")) {
      messageError("That file isn't a picture. Add a screenshot, or paste the text.");
      return;
    }
    const job = pictureJob;
    reading = true;
    $("picture-image").hidden = false;
    $("picture-image").src = URL.createObjectURL(file);
    $("picture").hidden = false;
    $("picture-progress").hidden = false;
    $("picture-progress").removeAttribute("value");
    pictureStatus("Reading the picture…");
    try {
      const { text, confidence } = await window.PictureReader.read(file, (done) => {
        if (job === pictureJob) $("picture-progress").value = done;
      });
      if (job !== pictureJob) return;
      if (!/[\p{L}\d]{2}/u.test(text)) {
        pictureStatus("No text was found in this picture. Try a clearer one, or type the message.", true);
      } else {
        const before = $("message").value.trim();
        $("message").value = (before ? `${before}\n\n${text}` : text).slice(0, $("message").maxLength);
        pictureStatus((confidence < 75 ? "This picture was hard to read, so expect mistakes. " : "") +
          "Compare the text below with your picture and fix anything wrong. Check web addresses letter by letter.");
      }
    } catch (error) {
      if (job !== pictureJob) return;
      if (error.message === "bad-picture") $("picture-image").hidden = true;
      pictureStatus(PICTURE_PROBLEMS[error.message] || "Something went wrong reading this picture. Try again, or type the message.", true);
    }
    reading = false;
    messageError("");
    $("picture-progress").hidden = true;
  }

  $("add-picture").addEventListener("click", () => $("picture-file").click());
  $("picture-file").addEventListener("change", () => { if ($("picture-file").files[0]) addPicture($("picture-file").files[0]); });
  $("picture-remove").addEventListener("click", () => { removePicture(); $("add-picture").focus(); });
  const canAdd = () => !$("view-check").hidden && !$("message-form").hidden;
  document.addEventListener("paste", (event) => {
    const data = event.clipboardData;
    // Copied text can carry a picture of itself. Prefer the text.
    if (!canAdd() || !data || data.getData("text/plain")) return;
    const file = [...data.files].find((f) => f.type.startsWith("image/"));
    if (file) { event.preventDefault(); addPicture(file); }
  });
  const holdsFiles = (event) => event.dataTransfer && [...event.dataTransfer.types].includes("Files");
  document.addEventListener("dragover", (event) => {
    if (!holdsFiles(event)) return;
    event.preventDefault(); // Without this the browser opens the file and leaves the page.
    $("message-form").classList.toggle("dropping", canAdd());
  });
  document.addEventListener("dragleave", (event) => { if (!event.relatedTarget) $("message-form").classList.remove("dropping"); });
  document.addEventListener("drop", (event) => {
    if (!holdsFiles(event)) return;
    event.preventDefault();
    $("message-form").classList.remove("dropping");
    if (canAdd() && event.dataTransfer.files[0]) addPicture(event.dataTransfer.files[0]);
  });

  /* ---------- Result ---------- */

  const VERDICTS = {
    message: {
      strong: ["!", "Strong warning signs", "This looks like a scam. Don't reply, click or pay."],
      some: ["?", "Some warning signs", "Don't act on it yet. Check with the sender another way first."],
      none: ["i", "No warning signs found", "This doesn't mean it's safe. If anything feels odd, check with the sender another way."],
      unknown: ["i", "Can't check this one", "This tool only understands English. Ask someone you trust to look at the message."]
    },
    call: {
      strong: ["!", "Strong warning signs", "This sounds like a scam. Hang up, and don't pay or share anything."],
      some: ["?", "Some warning signs", "Hang up and call back on an official number you find yourself."],
      none: ["i", "No warning signs found", "This doesn't mean the call was safe. If anything felt odd, call back on an official number."],
      unknown: ["?", "Not enough to tell", "You weren't sure about some important answers, so treat the call as suspicious for now."]
    }
  };
  const NEXT = {
    message: {
      strong: ["Don't use any link, number or address in the message.", "If it claims to be a company, open its app or type its web address yourself.", "If it claims to be someone you know, call them on the number you already had.", "Block the sender, then delete the message. Keep a screenshot if you lost money or were threatened."],
      some: ["Contact the sender using a number, app or address you already had, not one from the message.", "Show the message to someone you trust.", "Take your time. A genuine sender will wait."],
      none: ["Never send codes, PINs or passwords, even if a message looks fine.", "Were you expecting this? If not, check with the sender another way."],
      unknown: ["Don't click, reply or pay until someone you trust has read it."]
    },
    call: {
      strong: ["Hang up. You don't need to explain or be polite.", "Call your bank using the number on your card, from another phone if you can.", "Don't call back a number the caller gave you."],
      some: ["Find the official number on your card, a bill or the company's website.", "Tell someone you trust about the call."],
      none: ["Never share codes, PINs or passwords on a call.", "The number on your screen can be faked, so call back yourself if it matters."],
      unknown: ["Don't call back a number the caller gave you.", "Find the official number on your card, a bill or the company's website, and ask if they called you.", "Tell someone you trust about the call."]
    }
  };

  function messageBox(text, signs) {
    const box = el("div", { class: "message", tabindex: "0", role: "group", "aria-label": "The message" });
    for (const piece of highlight(text, signs)) {
      if (!piece.signs.length) { box.append(piece.text); continue; }
      const numbers = piece.signs.join(", ");
      box.append(el("mark", null, piece.text,
        el("span", { class: "num" }, el("span", { class: "sr" }, " Warning sign "), numbers)));
    }
    return box;
  }

  function signList(signs) {
    const list = el("ol", { class: "signs", role: "list" });
    signs.forEach((s, i) => list.append(el("li", null,
      el("span", { class: "num" }, String(i + 1)),
      el("div", null, el("h3", null, s.title), el("p", null, s.why)))));
    return list;
  }

  function showResult(result, kind) {
    hasResult = true;
    const [icon, title, advice] = VERDICTS[kind][result.level];
    const view = $("view-result");
    view.replaceChildren(el("div", { class: `verdict ${result.level}` },
      el("span", { class: "icon", "aria-hidden": "true" }, icon),
      el("div", null, el("h1", { tabindex: "-1" }, title), el("p", null, advice))));

    const evidence = el("div", { class: "evidence" });
    if (kind === "message") evidence.append(el("div", null, el("h2", null, "The message"), messageBox(result.text, result.signs)));
    if (result.signs.length) evidence.append(el("div", null, el("h2", null, "Why"), signList(result.signs)));
    if (evidence.children.length === 1) evidence.classList.add("single");
    if (evidence.children.length) view.append(evidence);

    const next = el("ul");
    NEXT[kind][result.level].forEach((step) => next.append(el("li", null, step)));
    if (result.unsure && result.level !== "strong" && result.level !== "unknown") next.append(el("li", null, "You weren't sure about some answers. Treat those as a reason to be careful."));
    view.append(el("div", { class: "next" }, el("h2", null, "What to do now"), next));
    view.append(el("div", { class: "actions" },
      el("button", { class: "primary", type: "button", onclick: () => restart(kind) }, "Check another"),
      el("a", { class: "quiet", href: "#help" }, kind === "call" ? "I already shared or paid" : "I already clicked or paid")));
    go("result");
  }

  function restart(kind) {
    $("message").value = "";
    $("call-form").reset();
    removePicture();
    $("view-result").replaceChildren();
    hasResult = false;
    setMode(kind);
    go("check");
  }

  /* ---------- Get help ---------- */

  const HELP = [
    { label: "I clicked a link", title: "You clicked a link", steps: [
      ["Close the page.", "Don't type anything into it. If you did, choose “I shared a password or code” as well."],
      ["Delete anything it downloaded.", "Don't open the file. If you installed an app, choose “I let them into my device”."],
      ["Update your device and run a virus scan.", "Windows has one built in: search for “Windows Security”. On a phone, install any waiting updates."],
      ["Watch your accounts for a few weeks.", "Look for payments or logins you don't recognise."]
    ]},
    { label: "I shared a password or code", title: "You shared a password, code or card details", steps: [
      ["If it was for your bank or card, call your bank now.", "Use the number on the back of your card. Ask them to block the card or account."],
      ["Change the password.", "Type the web address yourself or use the app. Don't use the link you were sent."],
      ["Change it anywhere else you used it.", "Start with your email, because it can reset your other passwords."],
      ["Sign out of all devices and turn on two-step login.", "Both are usually under Security in the account's settings."],
      ["If it was a WhatsApp or chat code, log in again straight away.", "Then warn your contacts not to trust messages sent from your account."]
    ]},
    { label: "I sent money", title: "You sent money", steps: [
      ["Call your bank or payment app now.", "Use the number on your card or in the app. Say: “I've been scammed. Can you stop or get back this payment?”"],
      ["If you paid by gift card, call the gift card company.", "Have the card and receipt ready. Money that hasn't been spent can sometimes be frozen."],
      ["If you paid in crypto, tell the exchange you used.", "It is rarely returned, but they may be able to flag the account."],
      ["Keep the evidence.", "Save messages, numbers, receipts and account names. Then stop replying."],
      ["Report it to the police or your country's fraud service.", "Your bank may ask for the report number."]
    ], warn: "Watch for a second scam. Anyone who offers to get your money back for a fee is a scammer too." },
    { label: "I let them into my device", title: "You let someone into your device", steps: [
      ["Disconnect it from the internet.", "Turn off Wi-Fi and mobile data, or unplug the cable. This cuts them off."],
      ["Call your bank from a different phone.", "Use the number on your card, even if no money seems to be missing."],
      ["Change your passwords on a different device.", "Start with your email, then your bank."],
      ["Remove the app they had you install.", "Look for names like AnyDesk, TeamViewer or QuickSupport."],
      ["Have it checked before you use it for banking again.", "Ask someone you trust or a local repair shop. They may suggest a full reset."]
    ]}
  ];

  HELP.forEach((topic) => {
    const button = el("button", { type: "button", "aria-pressed": "false" }, topic.label);
    button.addEventListener("click", () => {
      $("help-topics").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));
      const steps = el("ol", { class: "steps" });
      topic.steps.forEach(([what, how]) => steps.append(el("li", null, el("strong", null, what), how)));
      $("help-steps").replaceChildren(el("h2", null, topic.title), steps);
      if (topic.warn) $("help-steps").append(el("p", { class: "warn" }, topic.warn));
      $("help-steps").scrollIntoView({ block: "nearest" });
    });
    $("help-topics").append(button);
  });

  /* ---------- Practice ---------- */

  const practice = { started: false, order: [], at: 0, missed: [] };

  function startPractice() {
    const order = [...window.PRACTICE];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    Object.assign(practice, { started: true, order, at: 0, missed: [] });
    showQuestion();
  }

  function showQuestion() {
    const item = practice.order[practice.at];
    const body = el("div", null, messageBox(item.text, []));
    const actions = el("div", { class: "actions" });
    const feedback = el("div", { class: "feedback" });
    const guess = (saidScam) => {
      const right = saidScam === item.scam;
      if (!right) practice.missed.push(item);
      const signs = item.scam ? checkMessage(item.text).signs : [];
      const last = practice.at === practice.order.length - 1;
      if (signs.length) body.replaceChildren(messageBox(item.text, signs));
      actions.remove();
      const heading = el("h2", { tabindex: "-1" }, `${right ? "Correct" : "Not quite"}. This one is ${item.scam ? "a scam" : "real"}.`);
      feedback.append(heading, el("p", null, item.why));
      if (signs.length) feedback.append(el("h3", { style: "margin-top:1.5rem" }, "The clues"), signList(signs));
      feedback.append(el("div", { class: "actions" }, el("button", { class: "primary", type: "button",
        onclick: () => { practice.at++; if (last) showScore(); else showQuestion(); focusPractice(); } }, last ? "See your score" : "Next message")));
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "nearest" });
    };
    actions.append(
      el("button", { class: "primary", type: "button", onclick: () => guess(true) }, "It's a scam"),
      el("button", { class: "primary", type: "button", onclick: () => guess(false) }, "It's real"));
    $("view-practice").replaceChildren(
      el("h1", { tabindex: "-1" }, "Real or scam?"),
      el("p", { class: "progress" }, `Message ${practice.at + 1} of ${practice.order.length}`),
      el("div", { class: "card" }, el("p", { class: "from" }, item.from), body),
      actions, feedback);
  }

  function showScore() {
    const total = practice.order.length, score = total - practice.missed.length;
    const view = $("view-practice");
    view.replaceChildren(
      el("h1", { tabindex: "-1" }, `You got ${score} of ${total}`),
      el("p", { class: "lead" }, practice.missed.length ? "Here are the ones that caught you out." : "You spotted every one. Try it with your family."));
    if (practice.missed.length) {
      const list = el("ul", { class: "missed", role: "list" });
      practice.missed.forEach((item) => list.append(el("li", null,
        el("h2", null, item.scam ? "This was a scam" : "This was real"), el("p", null, item.from),
        messageBox(item.text, item.scam ? checkMessage(item.text).signs : []), el("p", null, item.why))));
      list.querySelectorAll("mark .num").forEach((n) => n.remove()); // no numbered list here
      view.append(list);
    }
    view.append(el("div", { class: "actions" }, el("button", { class: "primary", type: "button",
      onclick: () => { startPractice(); focusPractice(); } }, "Play again")));
  }

  function focusPractice() {
    window.scrollTo(0, 0);
    $("view-practice").querySelector("h1").focus({ preventScroll: true });
  }

  /* ---------- Start ---------- */

  $("year").textContent = new Date().getFullYear(); // keeps the copyright current
  window.addEventListener("hashchange", () => show(true));
  show(false);
})();
