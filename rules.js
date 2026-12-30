/* The warning signs the checker looks for.
 *
 * weight       1 = weak, 2 = medium. Weights add up (see checker.js).
 * serious      one of these alone gives the strongest verdict.
 * supportOnly  common in genuine messages, so ignored when it is the only sign.
 * negatable    skipped when the sentence says NOT to do it ("never share your PIN").
 *
 * Patterns run on text with straight quotes and look-alike letters already fixed.
 */
(function () {
  "use strict";

  // Things only a scammer needs from you.
  const SECRET =
    "(?:(?:verification|security|one[- ]?time|login|log-in|access|activation|authentication|confirmation|whatsapp|sms|\\d[- ]digit)\\s+(?:pass)?(?:code|pin|number)s?" +
    "|(?:the|that|this|your|ur)\\s+(?:\\d[- ]digit\\s+)?code\\b|\\botp\\b|\\bpin\\b(?!\\s+(?:drop|location))|passcode|(?<!wi-?fi\\s)password|\\bcvv\\b|\\bssn\\b" +
    "|social security number|card (?:number|details)|(?:online )?banking (?:login|details)|recovery phrase|seed phrase)";
  const GIVE = "(?:send|share|give|tell|text|forward|provide|confirm|read|reply with|respond with|message)";
  const GIFT = "(?:gift\\s?cards?|(?:itunes|steam|google play|amazon|apple|razer)\\s+(?:gift\\s+)?(?:cards?|vouchers?))";
  const CRYPTO = "(?:bitcoins?|btc|crypto(?:currency)?|usdt|tether|ethereum)";
  const re = (source) => new RegExp(source, "gi");

  const RULES = [
    /* ---------- What they ask for ---------- */
    {
      id: "secret", serious: true, negatable: true,
      title: "Asks for a code, PIN or password",
      why: "Real banks and companies don't ask you to send these. Anyone who has them can get into your account.",
      patterns: [
        re(`\\b${GIVE}\\b(?:[^.!?\\n]|\\.(?=\\d)){0,50}?${SECRET}`),
        re(`\\b(?:i|we)(?:'ll| will)?\\s+(?:just\\s+)?need\\s+(?:your|the|that)\\b(?:[^.!?\\n]|\\.(?=\\d)){0,30}?${SECRET}`),
        re(`\\bwhat(?:'s| is| was)\\s+(?:the|your|that)\\s+(?:code|pin|otp|password)\\b(?!\\s+for the (?:wi-?fi|door|gate))`)
      ]
    },
    {
      id: "gift-pay", serious: true, negatable: true,
      title: "Wants payment by gift card",
      why: "No real company, boss or government office takes gift cards as payment. Once the code is sent, the money is gone.",
      patterns: [
        re(`\\b(?:pay|payment|fee|fine|settle)\\b(?:[^.!?\\n]|\\.(?=\\d)){0,50}?${GIFT}`),
        re(`${GIFT}[^\\n]{0,120}?\\b(?:scratch|codes?|photos?|pictures?|pics?)\\b`),
        re(`\\bscratch\\b(?:[^.!?\\n]|\\.(?=\\d)){0,60}?\\b(?:codes?|cards?)\\b`)
      ]
    },
    {
      id: "gift", weight: 2, negatable: true,
      title: "Asks you to buy gift cards",
      why: "Scammers love gift cards because they are hard to trace or refund. Speak to the person before you buy any.",
      patterns: [re(`\\b(?:buy|purchase|get|send|pick up|grab|need)\\b(?:[^.!?\\n]|\\.(?=\\d)){0,50}?${GIFT}`)]
    },
    {
      id: "crypto", serious: true, negatable: true,
      title: "Wants cryptocurrency",
      why: "Crypto payments usually can't be reversed, which is why scammers ask for them.",
      patterns: [re(`\\b(?:send|pay|deposit|transfer|buy|invest)\\b(?:[^.!?\\n]|\\.(?=\\d)){0,50}?\\b${CRYPTO}\\b`)]
    },
    {
      id: "safe-account", serious: true, negatable: true,
      title: "Tells you to move your money",
      why: "A bank will never ask you to move money to keep it safe. The \"safe account\" belongs to the scammer.",
      patterns: [
        /\bsafe account\b/gi,
        /\b(?:move|transfer)\s+(?:all\s+)?(?:your|the)\s+(?:money|savings|funds|balance)\b(?:[^.!?\n]|\.(?=\d)){0,40}?\b(?:safe|secure|new|protected|another)\b/gi
      ]
    },
    {
      id: "remote", serious: true, negatable: true,
      title: "Wants control of your device",
      why: "These apps let a stranger see your screen and use your device, including your bank account.",
      patterns: [
        /\b(?:anydesk|teamviewer|ultraviewer|quicksupport|rustdesk)\b/gi,
        /\b(?:give|allow|grant|need)\b(?:[^.!?\n]|\.(?=\d)){0,30}?\bremote access\b/gi
      ]
    },
    {
      id: "wire", weight: 2, negatable: true,
      title: "Wants a hard-to-reverse payment",
      why: "Money sent this way is very hard to get back.",
      patterns: [/\b(?:western union|moneygram|wire transfer)\b/gi]
    },
    {
      id: "fee", weight: 2, negatable: true,
      title: "Asks for a fee first",
      why: "Paying a small fee to get a parcel, prize, job or loan is a very common trick. It also gives them your card details.",
      patterns: [
        /\b(?:processing|clearance|customs|release|(?:re-?)?delivery|handling|activation|training|administration|admin|shipping|unlock)\s+(?:fee|charge|payment)s?\b/gi,
        /\b(?:pay|send)\b(?:[^.!?\n]|\.(?=\d)){0,50}?\b(?:fee|deposit|tax|charge)\b(?:[^.!?\n]|\.(?=\d)){0,40}?\b(?:release|receive|claim|unlock|secure)\b/gi
      ]
    },
    {
      id: "bank-details", weight: 2, negatable: true,
      title: "Asks for your bank details",
      why: "Only share these with someone you have spoken to and are sure about.",
      patterns: [/\b(?:send|share|give|provide|confirm|reply with|need|update)\b(?:[^.!?\n]|\.(?=\d)){0,40}?\b(?:bank(?:ing)?|account)\s+(?:details|information|info|number)\b/gi]
    },
    {
      id: "verify", weight: 2, negatable: true,
      title: "Asks you to \"verify\" or \"update\" your details",
      why: "This is the usual way to lead you to a fake login page. Open the real app or website yourself instead.",
      patterns: [/\b(?:verify|confirm|update|validate|re-?activate|restore|unlock)\s+(?:your|ur)\s+(?:\w+\s+)?(?:account|identity|details|information|info|payment|billing|card|address|access)\b/gi]
    },
    {
      id: "money", weight: 1, negatable: true,
      title: "Asks you to send money",
      why: "Before you send anything, speak to the person on a number you already had.",
      patterns: [
        /\b(?:send|transfer|lend|loan)\b(?:[^.!?\n]|\.(?=\d)){0,30}?(?:[$£€₦₹]\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:dollars|pounds|euros|naira|rupees|usd|gbp)\b|\bmoney\b)/gi,
        /\b(?:pay|settle)\s+(?:a|this|an)\s+(?:urgent\s+)?(?:bill|invoice)\b(?:[^.!?\n]|\.(?=\d)){0,30}?\bfor me\b/gi
      ]
    },

    /* ---------- Pressure ---------- */
    {
      id: "isolate", serious: true,
      title: "Tries to stop you getting help",
      why: "Someone honest never minds you hanging up, calling your bank or asking your family.",
      patterns: [
        /\b(?:do not|don't|dont|never)\s+(?:tell|inform|contact|call|speak to|talk to)\s+(?:your|the)\s+(?:bank|family|police|husband|wife|children|parents)\b/gi,
        /\bstay on the (?:line|phone|call)\b/gi,
        /\b(?:do not|don't|dont)\s+hang up\b/gi
      ]
    },
    {
      id: "secrecy", weight: 2,
      title: "Asks you to keep it secret",
      why: "Scammers want you to decide alone. Telling someone you trust is the best thing you can do.",
      patterns: [
        /\b(?:do not|don't|dont)\s+(?:tell|mention (?:this|it) to)\s+(?:anyone|anybody|any one)\b(?!\s+(?:your|the|this|what|else your)\b)/gi,
        /\b(?:do not|don't|dont)\s+tell\s+(?:my\s+)?(?:mum|mom|mummy|mommy|dad|daddy|grandma|grandpa)\b/gi,
        /\bkeep (?:this|it)\s+(?:a |strictly )?(?:secret|confidential|private|between us|quiet)\b/gi
      ]
    },
    {
      id: "threat", weight: 2,
      title: "Threatens you",
      why: "Fear makes people act before they think. Real organisations give you time and write to you properly.",
      patterns: [
        /\b(?:account|card|access|service|profile|number|line|mailbox)\b(?:[^.!?\n]|\.(?=\d)){0,30}?\b(?:suspended|locked|blocked|closed|restricted|deactivated|terminated|disabled|on hold|disconnected|limited)\b/gi,
        /\b(?:arrest(?:ed)?|arrest warrant|legal action|prosecut\w+|deport\w+|court action|bailiffs?)\b/gi,
        /\bavoid\s+(?:a\s+|any\s+|further\s+|additional\s+)?(?:penalt\w+|fines?|charges|suspension|disconnection|prosecution|closure)\b/gi
      ]
    },
    {
      id: "blackmail", serious: true,
      title: "Threatens to share something private",
      why: "This is blackmail, and it is often a bluff sent to thousands of people. Don't pay or reply. Keep the message and tell the police or someone you trust.",
      patterns: [
        /\b(?:compromising|intimate|nudes?|explicit|embarrassing)\b[^\n]{0,140}?\b(?:contacts|friends|family|everyone|online|publish|release)\b/gi,
        /\b(?:hacked|recorded)\s+(?:you|your (?:device|computer|phone|webcam|camera))\b[^\n]{0,160}?\b(?:pay|send|contacts)\b/gi
      ]
    },
    {
      id: "urgent", weight: 1, supportOnly: true,
      title: "Rushes you",
      why: "Rushing you is how scammers stop you checking. It is always OK to wait.",
      patterns: [
        /\burgent(?:ly)?\b/gi,
        /\b(?:act|respond|reply|pay|call|click|verify|confirm)\s+(?:us\s+)?(?:now|immediately|right away|asap|today|fast|quickly)\b/gi,
        /\bimmediate(?:ly)?\s+(?:action|attention|payment|response)\b/gi,
        /\b(?:pay|reply|respond|verify|confirm|call|act|click|claim|settle|update)\b(?:[^.!?\n]|\.(?=\d)){0,60}?\bwithin\s+(?:the next\s+)?\d+\s?(?:hours?|hrs?|minutes?|mins?)\b/gi,
        /\b(?:final|last)\s+(?:notice|warning|chance|reminder)\b/gi,
        /\b(?:expires?|ends?)\s+(?:today|tonight|in \d+\s?(?:hours?|hrs?))\b/gi,
        /\b(?:only|just)\s+\d+\s+(?:spots?|places?|slots?)\s+(?:left|remaining)\b/gi
      ]
    },

    /* ---------- Common stories ---------- */
    {
      id: "new-number", weight: 2,
      title: "Someone you know, on a new number",
      why: "Scammers pretend to be family with a lost or broken phone. Call the person on their old number first.",
      patterns: [
        /\b(?:this is|it's|here is|here's)?\s*my\s+(?:new|temporary)\s+(?:number|phone)\b/gi,
        /\b(?:lost|broke|dropped|smashed|cracked)\s+my\s+(?:phone|mobile)\b/gi,
        /\bmy\s+(?:phone|mobile)\s+(?:is\s+|got\s+|has\s+)?(?:broken|broke|lost|stolen|smashed|damaged)\b/gi,
        /\b(?:friend's|temporary)\s+(?:phone|number)\b/gi
      ]
    },
    {
      id: "parcel", weight: 2,
      title: "A problem with a parcel",
      why: "Fake delivery messages are among the most common scams. Check in the shop's or courier's own app.",
      patterns: [/\b(?:parcel|package|delivery|shipment)\b[^\n]{0,80}?\b(?:unpaid|on hold|held|could not be delivered|couldn't be delivered|unable to deliver|undeliverable|incomplete address|reschedule|customs)\b/gi]
    },
    {
      id: "prize", weight: 2,
      title: "Says you have won something",
      why: "You can't win a competition you never entered.",
      patterns: [
        /\byou(?:'ve| have| are)?\s+(?:just\s+)?(?:won|been (?:chosen|selected) (?:to (?:receive|win)|as (?:a|our|the) (?:lucky )?winner)|(?:a|our|the)\s+(?:lucky\s+)?winner)\b/gi,
        /\b(?:claim|collect)\s+your\s+(?:free\s+)?(?:prize|reward|gift|winnings)\b/gi,
        /\b(?:lottery|jackpot|lucky winner)\b/gi
      ]
    },
    {
      id: "job", weight: 2,
      title: "Easy money for easy work",
      why: "Real employers don't offer high pay for simple tasks to people they have never met.",
      patterns: [
        /\b(?:earn|make|paid|pays?)\b(?:[^.!?\n]|\.(?=\d)){0,30}?[$£€₦₹]?\s?\d[\d,.]*(?:[^.!?\n]|\.(?=\d)){0,20}?\b(?:a|per|every|each)\s+(?:day|hour|week)\b/gi,
        /\bno experience\s+(?:is\s+)?(?:needed|required|necessary)\b/gi,
        /\bwork from home\s+(?:job|opportunity|and earn)\b/gi,
        /\b(?:remote|part[- ]time|online)\s+(?:job|position|role|work)\b[^\n]{0,100}?\b(?:whatsapp|telegram)\b/gi
      ]
    },
    {
      id: "invest-sure", serious: true,
      title: "Promises sure profit",
      why: "Nobody can guarantee profit. If it were true, they wouldn't need your money.",
      patterns: [
        /\bguaranteed\s+(?:\w+\s+)?(?:returns?|profits?|income)\b/gi,
        /\b(?:double|triple)\s+your\s+(?:money|investment|savings|deposit)\b/gi,
        /\b\d+\s?%\s+(?:daily|weekly|monthly|guaranteed)\b/gi,
        /\brisk[- ]free\s+(?:investment|returns?|profits?|trading)\b/gi
      ]
    },
    {
      id: "invest", weight: 2,
      title: "An investment tip from a stranger",
      why: "Investment scams often start friendly and show you fake profits. Talk to someone you trust first.",
      patterns: [/\b(?:trading|investment|forex)\s+(?:platform|signals?|mentor|group|opportunity|expert)\b/gi]
    },
    {
      id: "stranded", weight: 2,
      title: "A sudden emergency",
      why: "A sudden crisis is a common story to make you send money. Check with someone else who knows the person.",
      patterns: [/\b(?:stuck|stranded|detained)\b(?:[^.!?\n]|\.(?=\d)){0,40}?\b(?:airport|hospital|customs|abroad|overseas|border|hotel)\b/gi, /\b(?:in|to)\s+(?:jail|prison)\b|\b(?:been|got)\s+arrested\b/gi]
    },
    {
      id: "refund", weight: 2,
      title: "Unexpected money for you",
      why: "Surprise refunds, grants and inheritances are bait to get your details or a \"fee\".",
      patterns: [
        /\b(?:claim|entitled to|eligible for|owed|due)\b(?:[^.!?\n]|\.(?=\d)){0,40}?\b(?:refund|rebate|grant|compensation|inheritance)\b/gi,
        /\b(?:unclaimed|inheritance)\b(?:[^.!?\n]|\.(?=\d)){0,40}?\b(?:funds?|money|million|estate)\b/gi
      ]
    },
    {
      id: "virus", weight: 2,
      title: "Says your device has a problem",
      why: "Nobody can tell from a message or call that your device has a virus.",
      patterns: [
        /\b(?:computer|device|phone|pc|laptop)\s+(?:is|has been|may be)\s+(?:infected|hacked|compromised)\b/gi,
        /\bvirus(?:es)?\s+(?:detected|found)\b/gi
      ]
    },
    {
      id: "activity", weight: 1, supportOnly: true,
      title: "Warns of strange activity",
      why: "Real alerts exist, but scammers copy them. Check in your own app, not through the message.",
      patterns: [/\b(?:unusual|suspicious|unauthori[sz]ed|unrecogni[sz]ed)\s+(?:\w+\s+)?(?:activity|login|log-in|sign-in|transaction|payment|access|device)\b/gi]
    },
    {
      id: "move-chat", weight: 1, supportOnly: true,
      title: "Moves you to another app",
      why: "Scammers move the chat somewhere harder to trace.",
      patterns: [/\b(?:message|text|add|contact|chat with|reach|write to)\s+(?:me|us|him|her|our \w+)\s+(?:on|via|through)\s+(?:whatsapp|telegram|signal)\b/gi]
    },
    {
      id: "greeting", weight: 1, supportOnly: true,
      title: "Doesn't use your name",
      why: "A company you have an account with usually knows your name.",
      patterns: [/\b(?:dear|hello|attention)\s+(?:valued\s+)?(?:customer|user|client|sir|madam|account holder|beneficiary|member|winner)\b/gi]
    },
    {
      id: "click", weight: 1, supportOnly: true, negatable: true,
      title: "Pushes you to a link",
      why: "Don't use the link. Type the address yourself or open the app.",
      patterns: [/\b(?:click|tap|follow|visit|use)\s+(?:on\s+)?(?:here|(?:the|this)\s+(?:secure\s+)?link|below)\b/gi]
    },
    {
      id: "call-number", weight: 1, supportOnly: true,
      title: "Gives you a number to call",
      why: "The number may lead to the scammer. Use the one on your card or a past bill.",
      patterns: [/\bcall\s+(?:us\s+)?(?:now\s+|immediately\s+)?(?:on\s+|at\s+)?\+?\(?\d[\d\s()-]{7,}\d/gi]
    }
  ];

  const LINK_SIGNS = {
    "link-brand": { serious: true, title: "Web address pretends to be a known name", why: "The well-known name is there to fool you. This is not that company's real address." },
    "link-letters": { serious: true, title: "Look-alike letters in a web address", why: "Some letters come from another alphabet, so the address looks real but goes somewhere else." },
    "link-at": { serious: true, title: "Web address hides where it goes", why: "Everything before the @ is a disguise. The link really goes to what comes after it." },
    "link-ip": { serious: true, title: "Web address is just numbers", why: "Real companies use a name, not a row of numbers." },
    "link-file": { serious: true, title: "Link downloads an app or program", why: "Installing something from a message can give a stranger control of your device." },
    "link-short": { weight: 2, title: "Shortened link", why: "Short links hide where they really go." },
    "link-words": { weight: 2, title: "Made-up looking web address", why: "Words like \"secure\", \"verify\" or \"claim\" joined with dashes are common in fake sites." },
    "link-ending": { weight: 1, title: "Unusual web address ending", why: "This ending is cheap to buy and often used for throwaway sites." }
  };

  const HIDDEN_LETTERS = {
    id: "hidden-letters", weight: 2, title: "Disguised letters",
    why: "Some words mix in look-alike or invisible letters. That is done to slip past spam filters."
  };

  // `first`: the name is an ordinary word too, so only match it at the start.
  const BRANDS = [
    { name: "paypal" }, { name: "amazon", also: ["amazonaws.com", "amazon.jobs"] }, { name: "netflix" },
    { name: "microsoft", also: ["microsoftonline.com"] }, { name: "google", also: ["googleapis.com", "googleusercontent.com", "withgoogle.com"] },
    { name: "facebook", also: ["facebookmail.com"] }, { name: "instagram" }, { name: "whatsapp" }, { name: "apple", first: true },
    { name: "icloud" }, { name: "fedex" }, { name: "usps" }, { name: "dhl" }, { name: "royalmail" }, { name: "evri" },
    { name: "hsbc" }, { name: "barclays" }, { name: "lloydsbank" }, { name: "natwest" }, { name: "santander" },
    { name: "wellsfargo" }, { name: "bankofamerica" }, { name: "citibank" }, { name: "chase", first: true },
    { name: "gtbank" }, { name: "zenithbank" }, { name: "accessbank", also: ["accessbankplc.com"] },
    { name: "coinbase" }, { name: "binance" }, { name: "hmrc" }, { name: "irs", first: true }
  ];

  const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "ow.ly", "shorturl.at", "tiny.cc", "rebrand.ly", "s.id", "t.ly"];
  const ODD_ENDINGS = ["xyz", "top", "icu", "click", "buzz", "cfd", "sbs", "cyou", "rest", "monster", "quest", "vip", "loan"];

  const CALL_QUESTIONS = [
    { id: "c-secret", serious: true, ask: "Did they ask for a code, PIN or password?", title: "They asked for a code, PIN or password", why: "Your real bank will never ask for these on a call." },
    { id: "c-money", serious: true, ask: "Did they tell you to move money, or pay with gift cards or crypto?", title: "They told you to move money or pay in an unusual way", why: "No real bank, police force or company does this." },
    { id: "c-device", serious: true, ask: "Did they ask you to install an app or let them into your device?", title: "They wanted access to your device", why: "This lets a stranger see and use everything on it." },
    { id: "c-secretive", serious: true, ask: "Did they tell you to keep it secret or stay on the line?", title: "They tried to stop you getting help", why: "Someone honest never minds you hanging up to check." },
    { id: "c-rush", weight: 2, ask: "Did they rush, scare or threaten you?", title: "They rushed or scared you", why: "Fear and hurry stop people from checking." },
    { id: "c-angry", weight: 2, ask: "Did they object when you wanted to call back later?", title: "They didn't want you to call back", why: "A real caller will happily let you ring the official number." },
    { id: "c-claims", weight: 1, supportOnly: true, ask: "Did they say they were from a bank, the police, the government or a tech company?", title: "They claimed to be from somewhere official", why: "Anyone can say this, and the number on your screen can be faked." },
    { id: "c-surprise", weight: 1, supportOnly: true, ask: "Did they call you out of the blue?", title: "The call was unexpected", why: "Most phone scams start with a surprise call." }
  ];

  window.ScamRules = { RULES, LINK_SIGNS, HIDDEN_LETTERS, BRANDS, SHORTENERS, ODD_ENDINGS, CALL_QUESTIONS };
})();
