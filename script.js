const chat = document.getElementById("chat");
const form = document.getElementById("composer-form");
const input = document.getElementById("message-input");

function appendMessage(text, role) {
  const article = document.createElement("article");
  article.className = `message message--${role}`;

  if (role === "ai") {
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "AI";
    article.appendChild(avatar);
  }

  const bubble = document.createElement("p");
  bubble.className = "bubble";
  bubble.textContent = text;
  article.appendChild(bubble);

  chat.appendChild(article);
  chat.scrollTop = chat.scrollHeight;
}

const SCORE_POINTS = 95;
const SCORE_TITLE = "Pronunciation Accuracy";
const SCORE_FEEDBACK = "Perfect! You sound very natural.";

function appendScoreCard(score) {
  const article = document.createElement("article");
  article.className = "message message--ai message--score";

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = "AI";
  article.appendChild(avatar);

  const card = document.createElement("div");
  card.className = "score-card";

  const title = document.createElement("h2");
  title.className = "score-card__title";
  title.textContent = score?.title || SCORE_TITLE;

  const points = document.createElement("p");
  points.className = "score-card__points";

  const number = document.createElement("span");
  number.textContent = String(score?.score ?? SCORE_POINTS);

  const unit = document.createElement("span");
  unit.className = "score-card__unit";
  unit.textContent = "points";

  points.append(number, unit);

  const note = document.createElement("p");
  note.className = "score-card__note";
  note.textContent = score?.feedback || SCORE_FEEDBACK;

  card.append(title, points, note);
  article.appendChild(card);
  chat.appendChild(article);
  chat.scrollTop = chat.scrollHeight;
}

function replyTo(message) {
  const text = message.toLowerCase();

  if (/\b(menu|what do you have|what's on)\b/.test(text)) {
    return "Today we have coffee, tea, sandwiches, soup, and cake. What sounds good?";
  }

  if (/\bcoffee\b/.test(text)) {
    return "One cup of coffee. Would you like it hot or iced?";
  }

  if (/\btea\b/.test(text)) {
    return "A cup of tea, wonderful. Would you like green tea or black tea?";
  }

  if (/\b(sandwich|soup|cake|water|juice)\b/.test(text)) {
    return "Excellent choice. Would you like anything else with that?";
  }

  if (/\b(that's all|that is all|no thanks|nothing else|just that)\b/.test(text)) {
    return "Perfect. I'll bring that right over. Enjoy your meal!";
  }

  if (/\b(thank|thanks)\b/.test(text)) {
    return "You're very welcome. Is there anything else I can get for you?";
  }

  if (/\b(hello|hi|hey|good morning|good afternoon|good evening)\b/.test(text)) {
    return "Hello! Welcome in. What would you like to order today?";
  }

  return "Of course. Could you tell me a little more about what you'd like?";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const message = input.value.trim();
  if (!message || input.disabled) {
    return;
  }

  appendMessage(message, "user");
  input.value = "";

  const reply = replyTo(message);

  window.setTimeout(() => {
    appendScoreCard();
  }, 350);

  window.setTimeout(() => {
    appendMessage(reply, "ai");
  }, 800);

  enqueuePracticeSave(message, reply);
});

const authPanel = document.getElementById("auth-panel");
const authForm = document.getElementById("auth-form");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const authSubmit = document.getElementById("auth-submit");
const authSwitch = document.getElementById("auth-switch");
const authNotice = document.getElementById("auth-notice");
const resendButton = document.getElementById("resend-button");
const userBar = document.getElementById("user-bar");
const userEmail = document.getElementById("user-email");
const userStatus = document.getElementById("user-status");
const logoutButton = document.getElementById("logout-button");
const composer = document.querySelector(".composer");
let authMode = "login";
let practiceSessionId = null;
let practiceUserId = null;
let sessionPromise = null;
let saveQueue = Promise.resolve();
let historyRequest = 0;

function setComposerEnabled(isEnabled) {
  input.disabled = !isEnabled;
  document.getElementById("send-button").disabled = !isEnabled;
}

function resetChatToWelcome() {
  chat.replaceChildren();
  appendMessage("Welcome to the restaurant. What would you like to order?", "ai");
}

async function loadPracticeHistory(userId) {
  const requestId = ++historyRequest;
  const client = window.supabaseClient;
  setComposerEnabled(false);

  try {
    if (!client) {
      return;
    }

    const { data: sessions, error: sessionError } = await client
      .from("practice_sessions")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (sessionError) {
      throw sessionError;
    }

    if (requestId !== historyRequest) {
      return;
    }

    resetChatToWelcome();
    const session = sessions?.[0];
    if (!session) {
      practiceSessionId = null;
      return;
    }

    practiceSessionId = session.id;

    const { data: messages, error: messageError } = await client
      .from("messages")
      .select("id, role, content")
      .eq("session_id", session.id)
      .order("created_at", { ascending: true });

    if (messageError) {
      throw messageError;
    }

    if (requestId !== historyRequest) {
      return;
    }

    const userMessageIds = messages.filter((message) => message.role === "user").map((message) => message.id);
    const scoresByMessage = {};

    if (userMessageIds.length) {
      const { data: scores, error: scoreError } = await client
        .from("pronunciation_scores")
        .select("message_id, score, title, feedback")
        .in("message_id", userMessageIds);

      if (scoreError) {
        throw scoreError;
      }

      scores.forEach((score) => {
        scoresByMessage[score.message_id] = score;
      });
    }

    if (requestId !== historyRequest) {
      return;
    }

    messages.forEach((message) => {
      if (message.role === "user") {
        appendMessage(message.content, "user");
        if (scoresByMessage[message.id]) {
          appendScoreCard(scoresByMessage[message.id]);
        }
        return;
      }

      if (message.role === "ai") {
        appendMessage(message.content, "ai");
      }
    });
  } catch (error) {
    if (requestId === historyRequest) {
      console.warn("학습 데이터를 불러오지 못했습니다.", error.message || error);
    }
  } finally {
    if (requestId === historyRequest) {
      setComposerEnabled(true);
      input.focus();
    }
  }
}

function resetPracticeSession() {
  practiceSessionId = null;
  practiceUserId = null;
  sessionPromise = null;
}

async function createPracticeSession() {
  const client = window.supabaseClient;
  const { data, error } = await client
    .from("practice_sessions")
    .insert({ title: "Restaurant Ordering Practice" })
    .select("id")
    .single();

  if (error) {
    sessionPromise = null;
    throw error;
  }

  practiceSessionId = data.id;
  return data.id;
}

function ensurePracticeSession() {
  if (practiceSessionId) {
    return Promise.resolve(practiceSessionId);
  }

  if (!sessionPromise) {
    sessionPromise = createPracticeSession();
  }

  return sessionPromise;
}

async function savePracticeTurn(userText, aiText) {
  const client = window.supabaseClient;
  if (!client) {
    return;
  }

  const { data: authData, error: authError } = await client.auth.getSession();
  if (authError) {
    throw authError;
  }

  if (!authData.session?.user) {
    return;
  }

  const sessionId = await ensurePracticeSession();
  const { data: userMessage, error: userError } = await client
    .from("messages")
    .insert({
      session_id: sessionId,
      role: "user",
      content: userText,
    })
    .select("id")
    .single();

  if (userError) {
    throw userError;
  }

  const { error: scoreError } = await client.from("pronunciation_scores").insert({
    message_id: userMessage.id,
    score: SCORE_POINTS,
    title: SCORE_TITLE,
    feedback: SCORE_FEEDBACK,
  });

  if (scoreError) {
    throw scoreError;
  }

  const { error: aiError } = await client.from("messages").insert({
    session_id: sessionId,
    role: "ai",
    content: aiText,
  });

  if (aiError) {
    throw aiError;
  }
}

function enqueuePracticeSave(userText, aiText) {
  saveQueue = saveQueue
    .then(() => savePracticeTurn(userText, aiText))
    .catch((error) => {
      console.warn("학습 데이터를 저장하지 못했습니다.", error.message || error);
    });
}

function parseEnv(text) {
  const env = {};

  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const separator = trimmed.indexOf("=");
    if (separator === -1) {
      return;
    }

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    env[key] = value;
  });

  return env;
}

async function connectSupabase() {
  try {
    const response = await fetch("./.env.local", { cache: "no-store" });
    if (!response.ok) {
      console.warn("Supabase: .env.local 파일을 읽지 못했습니다.");
      return;
    }

    const env = parseEnv(await response.text());
    const url = env.SUPABASE_URL;
    const key = env.SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
      console.warn("Supabase: .env.local에 Project URL과 Publishable Key를 넣어 주세요.");
      return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      console.warn("Supabase 라이브러리를 불러오지 못했습니다.");
      return;
    }

    const client = window.supabase.createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    window.supabaseClient = client;

    const { data, error } = await client.auth.getSession();
    if (error) {
      console.warn("Supabase 연결에 실패했습니다.", error.message);
      showNotice("로그인 서버에 연결하지 못했습니다. 연습은 계속할 수 있습니다.", "error");
      setChatVisible(true);
      return;
    }

    client.auth.onAuthStateChange((_event, session) => {
      renderSession(session);
    });
    renderSession(data.session);
    console.info("Supabase에 연결되었습니다.");
  } catch (error) {
    console.warn("Supabase 환경변수를 불러오지 못했습니다. 페이지를 로컬 서버로 열어 주세요.", error);
    showNotice("Supabase 환경변수를 불러오지 못했습니다. 페이지를 로컬 서버로 열어 주세요.", "error");
    setChatVisible(true);
  }
}

function redirectUrl() {
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  return url.toString();
}

function showNotice(message, kind) {
  authNotice.className = "auth-notice" + (kind ? ` auth-notice--${kind}` : "");
  authNotice.hidden = !message;
  authNotice.textContent = message || "";
}

function setChatVisible(isVisible) {
  chat.hidden = !isVisible;
  composer.hidden = !isVisible;
  authPanel.hidden = isVisible;
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";
  document.getElementById("auth-title").textContent = isSignup ? "회원가입" : "로그인";
  document.getElementById("auth-help").textContent = isSignup
    ? "이메일로 가입하면 인증 메일이 발송됩니다. 메일 속 링크를 누른 뒤 로그인하세요."
    : "이메일과 비밀번호로 로그인하세요.";
  authSubmit.textContent = isSignup ? "회원가입" : "로그인";
  authSwitch.textContent = isSignup ? "이미 계정이 있나요? 로그인" : "계정이 없나요? 회원가입";
  authPassword.autocomplete = isSignup ? "new-password" : "current-password";
}

function renderSession(session) {
  const user = session?.user;
  const showingChat = !chat.hidden;

  if (!user) {
    historyRequest += 1;
    resetPracticeSession();
    resetChatToWelcome();
    setComposerEnabled(true);
    userBar.hidden = true;
    userEmail.textContent = "";
    userStatus.textContent = "";
    setChatVisible(false);
    if (showingChat || document.activeElement === document.body) {
      authEmail.focus();
    }
    return;
  }

  const shouldLoadHistory = practiceUserId !== user.id;
  if (shouldLoadHistory) {
    practiceSessionId = null;
    sessionPromise = null;
    practiceUserId = user.id;
  }

  userEmail.textContent = user.email || "로그인됨";
  userStatus.textContent = user.email_confirmed_at
    ? "이메일 인증 완료"
    : "이메일 인증 대기. 받은 편지함의 링크를 확인해 주세요.";
  userBar.hidden = false;
  setChatVisible(true);
  if (shouldLoadHistory) {
    loadPracticeHistory(user.id);
  }
}

function authErrorMessage(error) {
  const message = error?.message || "";

  if (/invalid login credentials/i.test(message)) {
    return "이메일 또는 비밀번호가 올바르지 않습니다.";
  }

  if (/email not confirmed/i.test(message)) {
    resendButton.hidden = false;
    return "이메일 인증이 아직 끝나지 않았습니다. 받은 편지함의 인증 링크를 눌러 주세요. 메일이 없으면 스팸함도 확인해 주세요.";
  }

  if (/already registered|already been registered/i.test(message)) {
    return "이미 가입된 이메일입니다. 로그인해 주세요.";
  }

  if (/password/i.test(message)) {
    return "비밀번호는 6자 이상이어야 합니다.";
  }

  return message || "요청을 처리하지 못했습니다.";
}

authSwitch.addEventListener("click", () => {
  showNotice("");
  setAuthMode(authMode === "login" ? "signup" : "login");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const client = window.supabaseClient;
  if (!client) {
    showNotice("Supabase에 연결되지 않았습니다. .env.local을 확인하고 로컬 서버로 열어 주세요.", "error");
    return;
  }

  const email = authEmail.value.trim();
  const password = authPassword.value;
  authSubmit.disabled = true;

  try {
    if (authMode === "signup") {
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectUrl() },
      });
      if (error) {
        throw error;
      }

      if (data.session) {
        showNotice("회원가입이 완료되었습니다.", "success");
      } else {
        showNotice(
          "인증 메일을 보냈습니다. 받은 편지함에서 링크를 누른 다음 로그인해 주세요. 메일이 보이지 않으면 스팸함도 확인해 주세요.",
          "info"
        );
        resendButton.hidden = false;
        setAuthMode("login");
      }
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        throw error;
      }
      showNotice("");
    }
  } catch (error) {
    showNotice(authErrorMessage(error), "error");
  } finally {
    authPassword.value = "";
    authSubmit.disabled = false;
  }
});

resendButton.addEventListener("click", async () => {
  const client = window.supabaseClient;
  const email = authEmail.value.trim();

  if (!client) {
    showNotice("Supabase에 연결되지 않았습니다.", "error");
    return;
  }

  if (!email) {
    showNotice("인증 메일을 다시 보내려면 이메일을 입력해 주세요.", "error");
    return;
  }

  resendButton.disabled = true;
  const { error } = await client.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: redirectUrl() },
  });
  resendButton.disabled = false;

  if (error) {
    showNotice(authErrorMessage(error), "error");
    return;
  }

  showNotice("인증 메일을 다시 보냈습니다. 받은 편지함과 스팸함을 확인해 주세요.", "success");
});

logoutButton.addEventListener("click", async () => {
  const client = window.supabaseClient;
  if (!client) {
    return;
  }

  logoutButton.disabled = true;
  const { error } = await client.auth.signOut();
  logoutButton.disabled = false;

  if (error) {
    userStatus.textContent = authErrorMessage(error);
  }
});

connectSupabase();
