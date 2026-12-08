import { EXECUTORS, personalEngineConfigured } from "./engines.js";
import { uiText } from "./display-copy.js";

// Personal credentials configured under 个人配置 → 个人凭证. Field names match
// the inputs there so the parent page can scroll to and focus the right card.
// Keep the rules in sync with credentialHint in web/app/access.js.
const agentCLIFields = EXECUTORS.filter(({ id }) => !["codebuddy", "codex", "claude-code"].includes(id))
  .map(({ id, label }) => [`agentCli.${id}`, id === "cursor" ? "Cursor CLI" : label]);

export const CREDENTIALS = {
  executors: "Trình thực thi",
  ...Object.fromEntries(agentCLIFields.map(([field, name]) => [field, `${name} API Key`])),
  codeBuddyApiKey: "CodeBuddy API Key",
  codexApiKey: "Codex API Key",
  claudeCodeApiKey: "Claude Code API Key",
  gitToken: "GitHub Git Token",
  gitSshKey: "Khóa SSH Git",
  gitHttpCredentials: "Token truy cập Git",
};

export function credentialFieldForEngine(engine) {
  if (engine === "codebuddy") return "codeBuddyApiKey";
  if (engine === "codex") return "codexApiKey";
  if (engine === "claude-code") return "claudeCodeApiKey";
  const field = `agentCli.${engine}`;
  return Object.hasOwn(CREDENTIALS, field) ? field : "executors";
}

// A CodeBuddy key only works on the edition that issued it, and the CLI
// treats an unrecognized environment as 国际站. Keep in sync with
// CODEBUDDY_ENVIRONMENTS in web/app/workbench.js and
// domain.NormalizeCodeBuddyInternetEnvironment.
export const CODEBUDDY_ENVIRONMENTS = [
  {
    value: "",
    label: "Quốc tế",
    site: "codebuddy.ai",
    keyUrl: "https://www.codebuddy.ai/profile/keys",
  },
  {
    value: "internal",
    label: "Trung Quốc",
    site: "copilot.tencent.com",
    keyUrl: "https://copilot.tencent.com/profile/",
  },
  {
    value: "ioa",
    label: "iOA",
    site: "tencent.sso.copilot.tencent.com",
    keyUrl: "https://tencent.sso.copilot.tencent.com/profile/keys",
  },
  { value: "cloudhosted", label: "企业域 · 专享版", enterprise: true },
  { value: "selfhosted", label: "企业域 · 私有化部署", enterprise: true },
];

const CODEBUDDY_ENVIRONMENT_ALIASES = new Map([
  ["public", ""],
  ["intl", ""],
  ["international", ""],
  ["Quốc tế", ""],
  ["china", "internal"],
  ["cn", "internal"],
  ["Trung Quốc", "internal"],
]);

// codeBuddyEnvironment returns null for a value the CLI would not recognize.
// The CLI receives the stored text as-is, so only the exact values count.
export function codeBuddyEnvironment(value) {
  const key = String(value || "").trim();
  return CODEBUDDY_ENVIRONMENTS.find((env) => env.value === key) || null;
}

// codeBuddyEnvironmentIntent guesses what an old free-text value meant
// (china → 国内站) so the fix can be preselected.
export function codeBuddyEnvironmentIntent(value) {
  const key = String(value || "").trim().toLowerCase();
  const normalized = CODEBUDDY_ENVIRONMENT_ALIASES.has(key)
    ? CODEBUDDY_ENVIRONMENT_ALIASES.get(key)
    : key;
  return CODEBUDDY_ENVIRONMENTS.find((env) => env.value === normalized) || null;
}

// codeBuddyEnvironmentLegacy is true for a stored value the CLI does not take
// as written; it connects to 国际站 until the value is saved again.
export function codeBuddyEnvironmentLegacy(value) {
  const raw = String(value || "").trim();
  return !!raw && !codeBuddyEnvironment(raw);
}

export function codeBuddyKeyURL(value) {
  return (codeBuddyEnvironmentIntent(value) || CODEBUDDY_ENVIRONMENTS[0])
    .keyUrl || "";
}

// Advisory only: a third-party model key is accepted but CodeBuddy answers it
// with 401.
export function codeBuddyKeyWarning(key) {
  const text = String(key || "").trim();
  if (!text || text.startsWith("ck_")) return "";
  return /^sk-/i.test(text)
    ? "Đây giống như Key của các mô hình bên thứ ba như DeepSeek, OpenAI, v.v., CodeBuddy sẽ từ chối nó; đối với Khóa của bên thứ ba, vui lòng điền Mã Claude hoặc chứng chỉ Codex trong cấu hình cá nhân và đặt URL cơ sở"
    : "Khóa API CodeBuddy thường bắt đầu bằng ck_; đảm bảo bạn đã sao chép khóa CodeBuddy";
}

// Where and how to get each credential. Keep in sync with
// assistantCredentialRules in internal/httpapi/assistant_run_view.go.
export const CREDENTIAL_GUIDES = {
  gitSshKey: {
    steps: [
      "Thêm khóa chung chuyên dụng vào tài khoản lưu trữ mã và cấp quyền ghi vào kho nếu cần",
      "Đi tới \"Cài đặt cá nhân → Khóa SSH Git\" để thêm khóa riêng không cần mật khẩu vào máy chủ và các kho trên cùng một máy chủ sẽ tự động chia sẻ nó; vui lòng quản trị viên nền tảng đăng ký khóa chung của máy chủ trong \"Quản lý nền tảng → Git Host Trust\"",
      "Hãy quay lại đây và thử lại",
    ],
  },
  gitHttpCredentials: {
    steps: [
      "Tạo token truy cập cá nhân có đặc quyền tối thiểu ở cấp kho trên nền tảng lưu trữ mã",
      "Đi tới \"Cài đặt cá nhân → Token truy cập Git\" để thêm token cho máy chủ HTTPS và bật \"Cung cấp cho không gian làm việc\"",
      "Hãy quay lại đây và thử lại",
    ],
  },
  gitToken: {
    url: "/#/settings",
    link: "Kết nối với GitHub",
    steps: [
      "Vào \"Cài đặt cá nhân\", nhấp vào \"Kết nối GitHub\", sao chép mã thiết bị và vào GitHub để ủy quyền",
      "Khi thêm kho, nhấp vào \"Chọn kho GitHub của tôi\" và chọn kho và nhánh chính.",
      "Khi quản trị viên chưa định cấu hình ủy quyền GitHub, bạn cũng có thể điền PAT theo cách thủ công với quyền đọc và ghi cho Nội dung và yêu cầu Kéo.",
      "Quay lại đây và nhấp vào \"Thử lại nút\"",
    ],
  },
  codeBuddyApiKey: {
    url: CODEBUDDY_ENVIRONMENTS[0].keyUrl,
    link: "Mở CodeBuddy để tạo Key",
    steps: [
      "在 CodeBuddy 账号所在站点创建 API Key 并复制",
      "Đi tới \"Cài đặt cá nhân → Khóa API CodeBuddy\", chọn cùng môi trường mạng, dán Khóa và lưu nó; Không thể sử dụng khóa từ các mô hình của bên thứ ba như DeepSeek ở đây",
      "Quay lại đây và nhấp vào \"Thử lại nút\"",
    ],
  },
  codexApiKey: {
    steps: [
      "Đi tới \"Cài đặt cá nhân → Khóa API Codex\" để điền Khóa (và URL cơ sở) và lưu hoặc chuyển phương thức xác thực của máy thực thi trở lại đăng nhập cục bộ.",
      "Quay lại đây và nhấp vào \"Thử lại nút\"",
    ],
  },
  claudeCodeApiKey: {
    steps: [
      "Đi tới \"Cài đặt cá nhân → Khóa API mã Claude\" để điền Khóa (và URL cơ sở) và lưu nó hoặc chuyển phương thức xác thực của máy thực thi trở lại đăng nhập cục bộ.",
      "Quay lại đây và nhấp vào \"Thử lại nút\"",
    ],
  },
};

// credentialGuide points the CodeBuddy link at the key page of the edition
// the credential owner has selected.
export function credentialGuide(field, owner) {
  if (field === "executors") return { steps: [uiText("在个人配置中添加要使用的执行器，再重试", "Add an executor in Personal settings and retry")] };
  if (field?.startsWith("agentCli.") && Object.hasOwn(CREDENTIALS, field)) {
    return { steps: [uiText(`到「个人配置 → ${CREDENTIALS[field]}」检查凭据，保存后重试`, `Open Personal settings → ${CREDENTIALS[field]} to check your credentials, save, and retry`)] };
  }
  const guide = CREDENTIAL_GUIDES[field];
  if (!guide || field !== "codeBuddyApiKey") return guide || null;
  const env = codeBuddyEnvironmentIntent(owner?.codeBuddyInternetEnvironment) || CODEBUDDY_ENVIRONMENTS[0];
  if (env.enterprise) {
    return { steps: [
      uiText("在企业 CodeBuddy 站点创建 API Key，在个人配置核对企业版本和服务地址", "Create an API key on your enterprise CodeBuddy site and verify the edition and service URL in Personal settings"),
      uiText("使用「测试连接」验证配置，再返回重试", "Use “Test connection” to verify the configuration, then return and retry"),
    ] };
  }
  if (owner?.codeBuddyBaseUrl) {
    return { steps: [uiText("在个人配置核对 CodeBuddy 自定义网关的 Base URL、密钥和模型权限", "Check the custom CodeBuddy gateway Base URL, API key, and model permissions in Personal settings"), uiText("使用「测试连接」验证网关，再返回重试", "Use “Test connection” to verify the gateway, then return and retry")] };
  }
  return { ...guide, url: env.keyUrl, link: uiText(`Mở CodeBuddy ${env.label}Tạo khóa`, `Open CodeBuddy ${env.label} to create a key`) };
}

export function credentialFieldConfigured(user, field) {
  if (field === "executors") return EXECUTORS.some(({ id }) => personalEngineConfigured(user, id));
  if (field.startsWith("agentCli.")) return personalEngineConfigured(user, field.slice("agentCli.".length));
  return Boolean(user?.[`${field}Configured`]);
}

const RULES = [
  ["executors", /配置至少一个 CLI 的凭据|选择已配置个人凭据的执行器/],
  ...agentCLIFields.map(([field, name]) => [field, new RegExp(`\\b${name}[^。\\n]{0,20}API Key`, "i")]),
  ["codexApiKey", /Codex[^。\n]{0,64}(?:API Key|\b40[13]\b)|\b40[13]\b[^。\n]{0,64}Codex/i],
  ["claudeCodeApiKey", /Claude Code[^。\n]{0,16}API Key/i],
  [
    "codeBuddyApiKey",
    /CodeBuddy[^。\n]{0,20}(API Key|Key|凭据)/i,
  ],
  [
    "gitSshKey",
    /Git SSH (?:密钥|私钥)/i,
  ],
  [
    "gitToken",
    /Git Token|工蜂[^。\n]{0,12}令牌|could not read Username|Authentication failed|HTTP Basic: Access denied|terminal prompts disabled|requested URL returned error: 40[13]/i,
  ],
];

// credentialHint recognizes errors caused by a missing or rejected personal
// credential. owner is true when the message says the credential belongs to
// the responsible user (LOOP runs use their credentials, not the viewer's).
export function credentialHint(text) {
  const message = String(text || "");
  if (!message) return null;
  for (const [field, rule] of RULES)
    if (rule.test(message))
      return {
        field,
        label: CREDENTIALS[field],
        owner: /责任人|Owner|该账号/i.test(message),
      };
  return null;
}

export function openCredentialSettings(field, sshRemote, { returnToQuickAccess = false } = {}) {
  const credential = field === "executors" || Object.hasOwn(CREDENTIALS, field) ? field : "";
  const resume = credential === "executors" && returnToQuickAccess;
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "agentflow-chat-open-view", view: "settings", credential,
        ...(credential === "gitSshKey" && sshRemote ? { sshRemote } : {}),
        ...(resume ? { returnToQuickAccess: true } : {}),
      },
      location.origin,
    );
  } else if (resume) {
    const current = new URL(location.href);
    current.searchParams.set("quickAccess", "1");
    history.replaceState(history.state, "", current);
    const settings = new URL("/", location.origin);
    for (const [key, source] of [["projectId", "projectId"], ["chatSession", "session"]]) {
      const value = current.searchParams.get(source);
      if (value) settings.searchParams.set(key, value);
    }
    settings.hash = "/settings/executors/quick-access";
    location.assign(settings);
  } else {
    location.href = credential === "executors" ? "/#/settings/executors" : credential ? `/#/settings/credential/${encodeURIComponent(credential)}` : "/#/settings";
  }
}
