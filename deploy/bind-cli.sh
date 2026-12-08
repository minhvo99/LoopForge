#!/usr/bin/env bash
# AgentFlow liên kết CLI trên máy này (bind-cli).
#
# Chạy trên máy cục bộ hoặc CVM để kết nối CLI Codex / Claude Code của máy
# với nền tảng: khi vai trò liên kết với máy thực thi này, tác vụ được chuyển tới CLI cục bộ;
# thông tin đăng nhập CLI luôn ở lại máy. Vai trò chưa liên kết vẫn dùng API Key trên đám mây.
#
# Cách dùng (mã liên kết tự có trong lệnh sao chép từ trang “Cá nhân → Máy thực thi”):
#   curl -fsSL https://<địa_chỉ_nền_tảng>/runners/install.sh | bash -s -- \
#     --server https://workflow.example.com --token <mã_liên_kết_máy_hoặc_token_truy_cập>
#
# 可选参数：
#   --name <名称>          机器显示名（默认主机名）
#   --concurrency <N>      最大并发任务数（默认 1）
#   --workspace <目录>     工作区根目录（绝对路径，默认 ~/.agentflow-runner/workspace）
#   --bin-dir <目录>       二进制安装目录（默认 ~/.local/bin）
#   --from <文件>          使用本地已编译的 agentflow-runner 二进制
#   --download-url <URL>   从指定 URL 下载二进制（含 {os} {arch} 占位符）
#   --source <目录>        平台未分发二进制时，从本地 AgentFlow 源码构建（需要 Go）
#   --service              安装常驻服务。macOS 用 launchd；Linux 有 systemd 时用用户服务，
#                          没有用户会话时会先拉起 systemd 用户实例。没有 systemd 时改为后台运行。
#   --no-start             只安装配置，不立即启动
#   --no-auto-update       禁止从平台自动更新（自定义二进制默认禁用）
#   --upgrade              原地升级已绑定的 runner，保留配置、机器绑定和工作区
#   --uninstall            卸载：通知平台注销机器、停止服务、删除 Runner 安装目录
#
# 默认直接从平台下载对应 OS/架构的二进制（由服务端 /runners/agentflow-runner 分发）。
# 脚本安装 agentflow-runner 和跨沙箱 Git/MCP、Gate MCP helper、写配置并启动
# daemon。Runner 仅主动连接平台，不开放任何入站端口。

set -euo pipefail

SERVER=""
TOKEN=""
NAME=""
CONCURRENCY="1"
WORKSPACE_ROOT=""
BIN_DIR="${HOME}/.local/bin"
LOCAL_BINARY=""
DOWNLOAD_URL=""
SOURCE_DIR=""
RUNNER_BUILD_SOURCE=""
INSTALL_SERVICE=0
NO_START=0
UNINSTALL=0
UPGRADE=0
AUTO_UPDATE=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --server) SERVER="${2:-}"; shift 2 ;;
    --token) TOKEN="${2:-}"; shift 2 ;;
    --name) NAME="${2:-}"; shift 2 ;;
    --concurrency) CONCURRENCY="${2:-1}"; shift 2 ;;
    --workspace)
      if [[ "${2:-}" != /* || "${2:-}" == *[[:cntrl:]]* ]]; then
        echo "[bind-cli] 错误: --workspace 需要执行机器上的绝对路径" >&2
        exit 1
      fi
      WORKSPACE_ROOT="$2"; shift 2 ;;
    --bin-dir) BIN_DIR="${2:-}"; shift 2 ;;
    --from) LOCAL_BINARY="${2:-}"; shift 2 ;;
    --download-url) DOWNLOAD_URL="${2:-}"; shift 2 ;;
    --source) SOURCE_DIR="${2:-}"; shift 2 ;;
    --strict-https) shift ;; # 兼容旧命令，省略协议时固定使用 HTTPS。
    --service) INSTALL_SERVICE=1; shift ;;
    --no-start) NO_START=1; shift ;;
    --no-auto-update) AUTO_UPDATE=0; shift ;;
    --upgrade) UPGRADE=1; shift ;;
    --uninstall) UNINSTALL=1; shift ;;
    *) echo "Tham số không rõ: $1" >&2; exit 1 ;;
  esac
done

# Vòng đời sản phẩm tùy chỉnh do bên cung cấp quản lý, tránh bị nền tảng tự ghi đè.
if [[ -n "$LOCAL_BINARY" || -n "$DOWNLOAD_URL" || -n "$SOURCE_DIR" ]]; then
  AUTO_UPDATE=0
fi

fail() { echo "[bind-cli] Lỗi: $*" >&2; exit 1; }
info() { echo "[bind-cli] $*"; }
warn() { echo "[bind-cli] Cảnh báo: $*" >&2; }

# systemctl --user dùng D-Bus người dùng. Khi SSH vào CVM, chạy bằng root hoặc shell hiện tại
# chưa có phiên đăng nhập, bus này chưa tồn tại và báo Failed to connect to bus.
# Bus hệ thống thường vẫn hoạt động: dùng nó bật linger và khởi động user@<uid>, sau đó trỏ
# XDG_RUNTIME_DIR tới /run/user/<uid> để có bus người dùng.
prepare_systemd_user_env() {
  local uid runtime
  uid="$(id -u)"
  runtime="/run/user/${uid}"
  if [[ -z "${XDG_RUNTIME_DIR:-}" && -d "${runtime}" ]]; then
    export XDG_RUNTIME_DIR="${runtime}"
  fi
  if [[ -n "${XDG_RUNTIME_DIR:-}" && -z "${DBUS_SESSION_BUS_ADDRESS:-}" && -S "${XDG_RUNTIME_DIR}/bus" ]]; then
    export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"
  fi
}

systemd_user_reachable() {
  systemctl --user show-environment >/dev/null 2>&1
}

# Chạy bằng người dùng hiện tại trước. Nếu thất bại thử sudo không mật khẩu: lệnh cài thường chạy qua curl|bash,
# không có terminal để nhập mật khẩu.
run_privileged() {
  if [[ "$(id -u)" -eq 0 ]]; then
    SYSTEMD_ASK_PASSWORD=0 "$@"
    return
  fi
  if SYSTEMD_ASK_PASSWORD=0 "$@" >/dev/null 2>&1; then
    return 0
  fi
  if command -v sudo >/dev/null 2>&1; then
    sudo -n "$@"
    return
  fi
  return 1
}

# Tham số quiet: kết nối bus nhưng không in giải thích. Trả về 0 nếu systemctl --user dùng được.
ensure_systemd_user_bus() {
  local announce="${1:-announce}" uid runtime user_name linger_ok attempt
  uid="$(id -u)"
  user_name="$(id -un)"
  runtime="/run/user/${uid}"
  linger_ok=0
  command -v systemctl >/dev/null 2>&1 || return 1
  SYSTEMD_ASK_PASSWORD=0 systemctl show --property=Version >/dev/null 2>&1 || return 1
  prepare_systemd_user_env
  if systemd_user_reachable; then
    return 0
  fi
  if [[ "${announce}" == announce ]]; then
    info "Chưa có bus systemd người dùng, đang khởi động instance cho ${user_name}..."
  fi
  if command -v loginctl >/dev/null 2>&1 && run_privileged loginctl enable-linger "${user_name}" >/dev/null 2>&1; then
    linger_ok=1
  fi
  run_privileged systemctl start "user@${uid}.service" >/dev/null 2>&1 || true
  if [[ -z "${XDG_RUNTIME_DIR:-}" || -S "${runtime}/bus" ]]; then
    export XDG_RUNTIME_DIR="${runtime}"
  fi
  attempt=0
  while [[ "${attempt}" -lt 10 ]]; do
    attempt=$((attempt + 1))
    if [[ -S "${runtime}/bus" && -z "${DBUS_SESSION_BUS_ADDRESS:-}" ]]; then
      export DBUS_SESSION_BUS_ADDRESS="unix:path=${runtime}/bus"
    fi
    if systemd_user_reachable; then
      if [[ "${announce}" == announce ]]; then
        if [[ "${linger_ok}" -eq 1 ]]; then
          info "Đã kết nối bus systemd người dùng; dịch vụ vẫn chạy sau khi đăng xuất"
        else
          info "Đã kết nối bus systemd người dùng"
        fi
      fi
      return 0
    fi
    sleep 0.2
  done
  return 1
}

require_systemd_user_bus() {
  if ensure_systemd_user_bus; then
    return 0
  fi
  if ! command -v systemctl >/dev/null 2>&1 || ! SYSTEMD_ASK_PASSWORD=0 systemctl show --property=Version >/dev/null 2>&1; then
    fail "Hệ thống không có systemd khả dụng, không thể cài dịch vụ thường trực. Bỏ --service để chạy trực tiếp trong terminal này"
  fi
  if [[ "$(id -u)" -eq 0 ]]; then
    fail "Không thể khởi động instance systemd người dùng. Kiểm tra systemd-logind đang chạy rồi cài lại"
  fi
  fail "Không thể kết nối bus systemd người dùng. Chạy trong terminal: sudo loginctl enable-linger $(id -un), rồi chạy lại lệnh cài"
}

# Container và máy phát triển đám mây thường có systemctl nhưng tiến trình số 1 không phải systemd.
linux_has_systemd() {
  command -v systemctl >/dev/null 2>&1 || return 1
  SYSTEMD_ASK_PASSWORD=0 systemctl show --property=Version >/dev/null 2>&1
}

shell_quote() { printf '%q' "$1"; }
xml_escape() { printf '%s' "$1" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g'; }

systemd_exec_arg() {
  local arg="$1"
  arg="${arg//\\/\\\\}"
  arg="${arg//\"/\\\"}"
  arg="${arg//%/%%}"
  arg="${arg//\$/\$\$}"
  printf '"%s"' "$arg"
}

# Kiểm tra pid có phải tiến trình chạy run-service.sh: argv[0] là tập lệnh này, hoặc argv[0]
# là bash/sh và argv[1] là tập lệnh này. Tệp PID có thể chứa giá trị cũ trước khi khởi động lại, PID đã bị
# tiến trình khác dùng lại; tiến trình xem hoặc sửa tập lệnh (less, vim…) cũng chứa đường dẫn trong lệnh và không được tính.
is_background_runner_pid() {
  local pid="$1"
  local -a args=()
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  if [[ -r "/proc/${pid}/cmdline" ]]; then
    mapfile -d '' -t args < "/proc/${pid}/cmdline" 2>/dev/null || return 1
  else
    read -r -a args <<< "$(ps -o args= -p "$pid" 2>/dev/null || true)" || true
  fi
  [[ "${#args[@]}" -gt 0 ]] || return 1
  [[ "${args[0]}" == "$BACKGROUND_SCRIPT" ]] && return 0
  case "${args[0]##*/}" in
    bash|sh) [[ "${args[1]:-}" == "$BACKGROUND_SCRIPT" ]] ;;
    *) return 1 ;;
  esac
}

# Chỉ gửi tín hiệu tới tiến trình run-service.sh đã xác minh lệnh. PID cũ trong tệp không khớp thì chỉ xóa tệp;
# nếu tệp PID mất hoặc hết hiệu lực, tìm run-service.sh đang chạy bằng lệnh trong /proc.
stop_background_runner() {
  local pid="" proc
  local -a pids=()
  if [[ -f "$BACKGROUND_PID" ]]; then
    pid="$(tr -d '[:space:]' < "$BACKGROUND_PID" 2>/dev/null || true)"
    rm -f "$BACKGROUND_PID"
  fi
  if [[ -n "$pid" ]] && is_background_runner_pid "$pid"; then
    pids+=("$pid")
  fi
  if [[ -n "$BACKGROUND_SCRIPT" && -d /proc ]]; then
    for proc in /proc/[0-9]*; do
      proc="${proc#/proc/}"
      [[ "$proc" == "$pid" || "$proc" == "$$" ]] && continue
      is_background_runner_pid "$proc" && pids+=("$proc")
    done
  fi
  [[ "${#pids[@]}" -gt 0 ]] || return 0
  for proc in "${pids[@]}"; do
    kill -TERM "$proc" >/dev/null 2>&1 || true
  done
  sleep 0.2
  for proc in "${pids[@]}"; do
    pkill -P "$proc" >/dev/null 2>&1 || true
  done
}

# Đọc crontab người dùng hiện tại vào CRONTAB_CURRENT. Khi đọc thành công hoặc xác định chưa có crontab,
# trả về 0; lỗi khác (quyền, không đọc được spool, v.v.) trả về 1 và ghi nguyên nhân vào CRONTAB_ERROR.
# Bên gọi phải hủy ghi khi thất bại: coi lỗi đọc là bảng rỗng rồi ghi lại sẽ ghi đè lịch của người dùng.
read_user_crontab() {
  local err_file status=0
  CRONTAB_CURRENT=""
  CRONTAB_ERROR=""
  err_file="$(mktemp "${TMPDIR:-/tmp}/bind-cli-crontab.XXXXXX")" || {
    CRONTAB_ERROR="Không thể tạo tệp tạm"
    return 1
  }
  CRONTAB_CURRENT="$(crontab -l 2>"$err_file")" || status=$?
  CRONTAB_ERROR="$(head -n 1 "$err_file" 2>/dev/null || true)"
  rm -f "$err_file"
  [[ "$status" -eq 0 ]] && return 0
  CRONTAB_CURRENT=""
  if [[ "$CRONTAB_ERROR" == *"no crontab for"* ]]; then
    CRONTAB_ERROR=""
    return 0
  fi
  [[ -n "$CRONTAB_ERROR" ]] || CRONTAB_ERROR="Mã thoát crontab -l ${status}"
  return 1
}

remove_background_reboot_hook() {
  command -v crontab >/dev/null 2>&1 || return 0
  local filtered
  if ! read_user_crontab; then
    warn "Đọc crontab thất bại（${CRONTAB_ERROR}）, crontab chưa thay đổi; hãy xóa thủ công mục khởi động # agentflow-runner nếu có"
    return 0
  fi
  [[ "$CRONTAB_CURRENT" == *"# agentflow-runner"* ]] || return 0
  filtered="$(printf '%s\n' "$CRONTAB_CURRENT" | grep -v '# agentflow-runner' || true)"
  printf '%s\n' "$filtered" | crontab - >/dev/null 2>&1 ||
    warn "Ghi lại crontab thất bại, hãy xóa thủ công mục khởi động # agentflow-runner"
}

install_background_reboot_hook() {
  command -v crontab >/dev/null 2>&1 || return 0
  [[ "$BACKGROUND_SCRIPT" != *" "* && "$RUNNER_HOME" != *" "* ]] || return 0
  local entry
  if ! read_user_crontab; then
    warn "Đọc crontab thất bại（${CRONTAB_ERROR}）, chưa cài tự khởi động để tránh ghi đè lịch hiện có; runner vẫn chạy nền trong lần này"
    return 0
  fi
  entry="@reboot ${BACKGROUND_SCRIPT} >> ${RUNNER_HOME}/runner.log 2>&1 # agentflow-runner"
  {
    if [[ -n "$CRONTAB_CURRENT" ]]; then
      printf '%s\n' "$CRONTAB_CURRENT" | grep -v '# agentflow-runner' || true
    fi
    printf '%s\n' "$entry"
  } | crontab - >/dev/null 2>&1 ||
    warn "Ghi crontab thất bại, chưa cài tự khởi động; runner vẫn chạy nền trong lần này"
}

launch_background_wrapper() {
  mkdir -p "$RUNNER_HOME"
  if command -v nohup >/dev/null 2>&1; then
    nohup "$BACKGROUND_SCRIPT" >> "${RUNNER_HOME}/runner.log" 2>&1 < /dev/null &
  else
    "$BACKGROUND_SCRIPT" >> "${RUNNER_HOME}/runner.log" 2>&1 < /dev/null &
  fi
  echo "$!" > "$BACKGROUND_PID"
  disown "$!" >/dev/null 2>&1 || true
}

# Khi không có systemd vẫn giữ runner chạy nền để quá trình cài không dừng ở lỗi khó hiểu.
start_background_runner() {
  local arg
  stop_background_runner
  {
    echo '#!/usr/bin/env bash'
    # @reboot chạy trực tiếp tập lệnh này, không qua launch_background_wrapper; tập lệnh tự ghi tệp PID,
    # nên sau khi khởi động lại tệp PID vẫn ghi đúng tiến trình hiện tại.
    echo "echo \$\$ > $(shell_quote "$BACKGROUND_PID")"
    echo "trap '' HUP"
    echo 'child=0'
    echo 'trap '\''if [[ "$child" != 0 ]]; then kill "$child" 2>/dev/null || true; fi; exit 0'\'' TERM INT'
    echo "export PATH=$(shell_quote "$USER_PATH")"
    echo "export AGENTFLOW_GATE_MCP_BINARY=$(shell_quote "$GATE_BINARY_PATTERN")"
    echo 'while true; do'
    printf '  %s' "$(shell_quote "$BINARY")"
    for arg in "${RUN_ARGS[@]}"; do
      printf ' %s' "$(shell_quote "$arg")"
    done
    echo ' &'
    echo '  child=$!'
    echo '  wait "$child" || true'
    echo '  sleep 5'
    echo 'done'
  } > "$BACKGROUND_SCRIPT"
  chmod 700 "$BACKGROUND_SCRIPT"
  launch_background_wrapper
  install_background_reboot_hook
  info "Cài xong, đang chạy nền. Nhật ký: ${RUNNER_HOME}/runner.log"
}

restart_background_runner() {
  [[ -x "$BACKGROUND_SCRIPT" ]] || fail "Không tìm thấy tập lệnh khởi động nền, không thể nâng cấp tại chỗ"
  stop_background_runner
  launch_background_wrapper
  install_background_reboot_hook
  info "Đã nâng cấp tại chỗ và khởi động lại tiến trình nền; giữ nguyên liên kết máy và workspace"
}

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "$ARCH" in
  arm64|aarch64) ARCH="arm64" ;;
  x86_64|amd64) ARCH="amd64" ;;
  *) fail "Kiến trúc không được hỗ trợ: $ARCH" ;;
esac
[[ "$OS" == "darwin" || "$OS" == "linux" ]] || fail "Hệ điều hành không được hỗ trợ: ${OS}(Windows hãy cài qua PowerShell)"

# Use the Mach-O slices instead of uname. A universal Runner installed under
# Rosetta can later be launched natively by launchd. List the native slice first.
macos_runner_arches() {
  local header="" entry_size little=0 arches
  if [[ -f "$1" ]]; then
    header="$(LC_ALL=C od -An -v -t x1 -N 8 "$1" | tr -d '[:space:]')"
  fi
  case "$header" in
    cffaedfe07000001) printf '%s\n' amd64; return ;;
    cffaedfe0c000001) printf '%s\n' arm64; return ;;
    cafebabe*) entry_size=20 ;;
    cafebabf*) entry_size=32 ;;
    bebafeca*) entry_size=20; little=1 ;;
    bfbafeca*) entry_size=32; little=1 ;;
    *) printf '%s\n' "$ARCH"; return ;;
  esac
  # A fat header is eight bytes. Bound the read to the architecture table
  # and accept only the CPU types for which we distribute Linux companions.
  arches=$(LC_ALL=C od -An -v -t u1 -N 4104 "$1" |
    awk -v stride="$entry_size" -v little="$little" '
      { for (i = 1; i <= NF; i++) bytes[count++] = $i }
      function word(offset,   i, value) {
        for (i = 0; i < 4; i++) value = 256 * value + bytes[offset + (little ? 3-i : i)]
        return value
      }
      END {
        slices = word(4)
        if (slices < 1 || 8 + slices * stride > count) exit 1
        for (slice = 0; slice < slices; slice++) {
          cpu = word(8 + slice * stride)
          if (cpu == 16777223) amd64 = 1
          if (cpu == 16777228) arm64 = 1
        }
        if (amd64 && arm64) print "arm64 amd64"
        else if (amd64) print "amd64"
        else if (arm64) print "arm64"
      }') || arches=""
  # uname reports x86_64 under Rosetta too. Intel Macs can use only amd64.
  if [[ "$arches" == "arm64 amd64" && "$ARCH" == "amd64" &&
        "$(PATH="$PATH:/usr/sbin" sysctl -n hw.optional.arm64 2>/dev/null || true)" != "1" ]]; then
    arches="amd64"
  fi
  printf '%s\n' "${arches:-$ARCH}"
}

RUNNER_HOME="${HOME}/.agentflow-runner"
ENV_FILE="${RUNNER_HOME}/env"
STATE_FILE="${RUNNER_HOME}/state.json"
BINARY="${BIN_DIR}/agentflow-runner"
GATE_BINARY_PATTERN="${BIN_DIR}/agentflow-gate-mcp-{os}-{arch}"
PLIST="${HOME}/Library/LaunchAgents/com.agentflow.runner.plist"
UNIT="${HOME}/.config/systemd/user/agentflow-runner.service"
BACKGROUND_SCRIPT="${RUNNER_HOME}/run-service.sh"
BACKGROUND_PID="${RUNNER_HOME}/service.pid"

if [[ -n "$WORKSPACE_ROOT" && ( "$UPGRADE" == "1" || "$UNINSTALL" == "1" ) ]]; then
  fail "--workspace 用于接入执行机器"
fi

# ---------- 卸载 ----------
if [[ "$UNINSTALL" == "1" ]]; then
  info "Đang dừng và gỡ agentflow-runner..."

  # Dừng daemon trước để tiến trình còn sống không dùng bootstrap token đăng ký lại ngay sau
  # khi API hủy đăng ký trả về; tạm giữ state/env cho yêu cầu hủy đăng ký bên dưới.
  if [[ "$OS" == "darwin" ]]; then
    [[ -f "$PLIST" ]] && launchctl unload "$PLIST" >/dev/null 2>&1 || true
  else
    stop_background_runner
    ensure_systemd_user_bus quiet || true
    systemctl --user stop agentflow-runner.service >/dev/null 2>&1 || true
  fi
  pkill -f 'agentflow-runner -server' >/dev/null 2>&1 || true

  # Đọc server URL và session token từ state.json trước rồi gọi API hủy đăng ký máy trực tiếp.
  # Cách này không phụ thuộc phiên bản nhị phân daemon: kể cả daemon cũ (không có logic chủ động hủy đăng ký),
  # máy chủ vẫn nhận biết và xóa bản ghi máy ngay.
  if [[ -f "$STATE_FILE" ]]; then
    SERVER_FROM_STATE=$(sed -n 's/.*"serverUrl"\s*:\s*"\([^"]*\)".*/\1/p' "$STATE_FILE" 2>/dev/null || true)
    SESSION_TOKEN=$(sed -n 's/.*"sessionToken"\s*:\s*"\([^"]*\)".*/\1/p' "$STATE_FILE" 2>/dev/null || true)
    if [[ -n "$SESSION_TOKEN" ]]; then
      # Đọc server URL từ tệp env (state.json có thể không có serverUrl)
      if [[ -z "$SERVER_FROM_STATE" ]] && [[ -f "$ENV_FILE" ]]; then
        SERVER_FROM_STATE=$(sed -n 's/^AGENTFLOW_SERVER_URL=//p' "$ENV_FILE" 2>/dev/null | head -1 || true)
      fi
      if [[ -n "$SERVER_FROM_STATE" ]]; then
        info "Đang báo nền tảng hủy đăng ký máy..."
        curl -fsSL -X POST -H "Authorization: Bearer $SESSION_TOKEN" \
          -H "Content-Type: application/json" -d '{}' \
          "$SERVER_FROM_STATE/runners/deregister" >/dev/null 2>&1 \
          && info "Nền tảng đã hủy đăng ký máy" \
          || info "Báo nền tảng thất bại (có thể do mạng; máy chủ sẽ tự dọn khi heartbeat hết hạn)"
      fi
    fi
  fi

  if [[ "$OS" == "darwin" ]]; then
    if [[ -f "$PLIST" ]]; then
      launchctl unload "$PLIST" >/dev/null 2>&1 || true
      rm -f "$PLIST"
      info "Đã gỡ dịch vụ launchd"
    fi
  else
    if [[ -f "$BACKGROUND_SCRIPT" || -f "$BACKGROUND_PID" ]]; then
      stop_background_runner
      remove_background_reboot_hook
      rm -f "$BACKGROUND_SCRIPT"
      info "Đã dừng chạy nền"
    fi
    if [[ -f "$UNIT" ]]; then
      ensure_systemd_user_bus quiet || true
      systemctl --user disable --now agentflow-runner.service >/dev/null 2>&1 || true
      rm -f "$UNIT"
      systemctl --user daemon-reload >/dev/null 2>&1 || true
      info "Đã gỡ dịch vụ systemd"
    fi
  fi
  # Dọn container riêng của runner và image tạm có thể còn lại sau khi thoát bất thường. Tên chỉ
  # được phép là agentflow-rt-*, không đụng tới control plane hay container của người dùng trên cùng máy.
  if command -v docker >/dev/null 2>&1; then
    while IFS= read -r container; do
      [[ -n "$container" ]] || continue
      docker rm -f "$container" >/dev/null 2>&1 || true
    done < <(docker ps -aq --filter 'name=^/agentflow-rt-' 2>/dev/null || true)
    while IFS= read -r image; do
      [[ -n "$image" ]] || continue
      docker rmi -f "$image" >/dev/null 2>&1 || true
    done < <(docker images --format '{{.Repository}}' 2>/dev/null | awk '/^agentflow-tmp-rt-/' || true)
    info "Đã dọn sandbox Docker và image tạm của runner"
  fi
  if [[ "$OS" == "darwin" ]]; then
    read -r -a runner_arches <<< "$(macos_runner_arches "$BINARY")"
    for runner_arch in "${runner_arches[@]}"; do
      rm -f "${BIN_DIR}/agentflow-runner-linux-${runner_arch}"
    done
  fi
  rm -f "$BINARY"
  rm -f "${BIN_DIR}"/agentflow-gate-mcp-darwin-amd64 \
    "${BIN_DIR}"/agentflow-gate-mcp-darwin-arm64 \
    "${BIN_DIR}"/agentflow-gate-mcp-linux-amd64 \
    "${BIN_DIR}"/agentflow-gate-mcp-linux-arm64
  rm -rf "$RUNNER_HOME"
  info "已删除二进制 ${BINARY}"
  info "已删除配置目录 ${RUNNER_HOME}"
  info "Gỡ cài đặt xong."
  exit 0
fi

if [[ "$UPGRADE" == "1" ]]; then
  [[ -f "$ENV_FILE" && -f "$STATE_FILE" && -f "$BINARY" ]] || fail "Không tìm thấy bản cài runner đầy đủ, không thể nâng cấp tại chỗ"
  if [[ -z "$SERVER" ]]; then
    SERVER=$(sed -n 's/^AGENTFLOW_SERVER_URL=//p' "$ENV_FILE" | head -1)
  fi
else
  [[ -n "$TOKEN" ]] || fail "Phải cung cấp --token (mã liên kết máy hoặc token truy cập do quản trị viên cấp)"
fi
[[ -n "$SERVER" ]] || fail "Phải cung cấp --server <địa_chỉ_nền_tảng_hoặc_hostname>"

# 沿用显式指定的协议。只传主机名时，默认使用 HTTPS。
case "$SERVER" in
  http://*|https://*) ;;
  *://*) fail "--server chỉ hỗ trợ http://, https:// hoặc hostname không có giao thức" ;;
  *) SERVER="https://${SERVER}" ;;
esac
server_address="${SERVER#*://}"
[[ -n "${server_address%%/*}" ]] || fail "Hostname --server không được rỗng"
SERVER="${SERVER%/}"
if [[ "$SERVER" == http://* ]]; then
  warn "使用明文 HTTP，绑定码和任务通信仅适用于可信内网"
fi

if [[ -n "$WORKSPACE_ROOT" ]]; then
  (umask 077; mkdir -p -- "$WORKSPACE_ROOT") || fail "无法创建工作区根目录 ${WORKSPACE_ROOT}"
  [[ -w "$WORKSPACE_ROOT" && -x "$WORKSPACE_ROOT" ]] || fail "工作区根目录不可写入 ${WORKSPACE_ROOT}"
fi

# ---------- 0. Kiểm tra CLI cục bộ trước ----------
info "Đang tìm CLI Agent cục bộ..."
for cli in claude codex codebuddy; do
  if command -v "$cli" >/dev/null 2>&1; then
    info "  Tìm thấy $cli: $(command -v "$cli")（$("$cli" --version 2>/dev/null | head -1 || echo không rõ phiên bản)）"
  else
    echo "[bind-cli] Gợi ý: không tìm thấy ${cli}, CLI này sẽ không kết nối nền tảng (đăng nhập CLI rồi chạy lại tập lệnh)" >&2
  fi
done

# ---------- 0.5 Trình duyệt Agent ----------
# sandbox docker có sẵn sidecar trình duyệt; thực thi cục bộ (runner/local/seatbelt) cần Chromium trên máy chủ.
find_chromium() {
  local name path
  for name in chromium chromium-browser google-chrome-stable google-chrome; do
    if path="$(command -v "$name" 2>/dev/null)"; then printf '%s\n' "$path"; return 0; fi
  done
  for path in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Chromium.app/Contents/MacOS/Chromium" \
    "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome \
    "$HOME"/Library/Caches/ms-playwright/chromium-*/chrome-mac*/"Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"; do
    if [[ -x "$path" ]]; then printf '%s\n' "$path"; return 0; fi
  done
  return 1
}
case "$(printf '%s' "${AGENTFLOW_BROWSER:-}" | tr '[:upper:]' '[:lower:]')" in
  off|0|false|no)
    info "AGENTFLOW_BROWSER=${AGENTFLOW_BROWSER}，bỏ qua kiểm tra trình duyệt Agent"
    ;;
  *)
    info "Đang tìm trình duyệt Agent..."
    if CHROMIUM_PATH="$(find_chromium)"; then
      info "  Tìm thấy Chromium: ${CHROMIUM_PATH}"
    elif command -v npx >/dev/null 2>&1; then
      info "  Không tìm thấy Chromium, đang cài Playwright Chromium vào cache người dùng (không cần sudo)..."
      # A stalled download must not hang the whole bind; it only costs browser tools.
      install_limit=""
      if command -v timeout >/dev/null 2>&1; then install_limit="timeout 600"; fi
      PLAYWRIGHT_DOWNLOAD_HOST="${PLAYWRIGHT_DOWNLOAD_HOST:-https://npmmirror.com/mirrors/playwright}" $install_limit npx -y playwright install chromium >/dev/null 2>&1 || true
      if CHROMIUM_PATH="$(find_chromium)"; then
        info "  Đã cài Chromium: ${CHROMIUM_PATH}"
      else
        echo "[bind-cli] Gợi ý: cài Chromium thất bại, tác vụ chạy cục bộ sẽ không có công cụ trình duyệt (sandbox docker không bị ảnh hưởng)" >&2
      fi
    else
      echo "[bind-cli] Gợi ý: không có Chromium và npx, tác vụ chạy cục bộ sẽ không có công cụ trình duyệt; cài Chrome rồi chạy lại tập lệnh" >&2
    fi
    ;;
esac

# ---------- 1. Cài tệp nhị phân ----------
download_runner_binary() {
  local target_os="$1" url
  if [[ -n "$DOWNLOAD_URL" && ( "$target_os" == "$OS" || "$DOWNLOAD_URL" == *"{os}"* ) ]]; then
    url="${DOWNLOAD_URL//\{os\}/$target_os}"
    url="${url//\{arch\}/$ARCH}"
  else
    url="${SERVER}/runners/agentflow-runner?os=${target_os}&arch=${ARCH}"
  fi
  info "Đang tải agentflow-runner từ ${url} (${target_os}/${ARCH})..."
  curl -fsSL "$url" -o "$TEMP_BINARY" && [[ -s "$TEMP_BINARY" ]]
}

build_runner_binary() {
  local target_os="$1" source="$2" command="${3:-agentflow-runner}" output="$TEMP_BINARY"
  [[ "$output" == /* ]] || output="$PWD/$output"
  info "Đang biên dịch ${command} từ mã nguồn ${source} (${target_os}/${ARCH})..."
  (cd "$source" && CGO_ENABLED=0 GOOS="$target_os" GOARCH="$ARCH" go build -o "$output" "./cmd/$command")
}

publish_runner_binary() {
  [[ -s "$TEMP_BINARY" ]] || fail "Tệp nhị phân runner tải về hoặc biên dịch bị rỗng"
  chmod +x "$TEMP_BINARY"
  mv -f "$TEMP_BINARY" "$1"
  TEMP_BINARY=""
}

stage_runner_binary() {
  mkdir -p "$BIN_DIR"
  TEMP_BINARY=$(mktemp "${BIN_DIR}/.agentflow-runner.XXXXXX")
  if [[ -n "$LOCAL_BINARY" ]]; then
    [[ -f "$LOCAL_BINARY" ]] || fail "Tệp nhị phân cục bộ không tồn tại: $LOCAL_BINARY"
    cp "$LOCAL_BINARY" "$TEMP_BINARY"
  elif [[ -n "$DOWNLOAD_URL" ]]; then
    download_runner_binary "$OS"
  else
    # Mặc định: nền tảng phân phối trực tiếp tệp nhị phân đúng OS/kiến trúc, không cần bộ công cụ Go cục bộ.
    if download_runner_binary "$OS"; then
      :
    else
      # Nền tảng chưa cấu hình phân phối: biên dịch từ mã nguồn cục bộ (--source hoặc thư mục hiện tại chứa mã nguồn checkout).
      AUTO_UPDATE=0
      RUNNER_BUILD_SOURCE="${SOURCE_DIR:-$PWD}"
      if [[ ! -d "$RUNNER_BUILD_SOURCE/cmd/agentflow-runner" ]]; then
        fail "Nền tảng chưa cung cấp tệp nhị phân và không tìm thấy mã nguồn. Chọn một cách:
  1) Quản trị viên đặt AGENTFLOW_SOURCE_ROOT (thư mục mã nguồn) hoặc AGENTFLOW_RUNNER_BINARY (bản biên dịch sẵn) rồi khởi động lại dịch vụ
  2) Thêm --source <thư_mục_mã_nguồn_AgentFlow> vào lệnh này (cần cài Go cục bộ)
  3) Thêm --from <đường_dẫn_tệp_nhị_phân_agentflow-runner_đã_biên_dịch> vào lệnh này"
      fi
      command -v go >/dev/null 2>&1 || fail "Chưa cài Go cục bộ, không thể biên dịch từ mã nguồn; hãy dùng --from để cung cấp tệp nhị phân"
      build_runner_binary "$OS" "$RUNNER_BUILD_SOURCE" \
        || fail "Biên dịch mã nguồn thất bại; kiểm tra phiên bản Go (cần 1.22+) hoặc dùng --from"
    fi
  fi
  [[ -s "$TEMP_BINARY" ]] || fail "Tệp nhị phân runner tải về hoặc biên dịch bị rỗng"
}

is_linux_runner_binary() {
  local binary="$1" machine size layout offset table_size
  case "${2:-$ARCH}" in
    amd64) machine=62 ;;
    arm64) machine=183 ;;
    *) return 1 ;;
  esac
  size=$(wc -c < "$binary") || return 1
  local decode_bytes='
    { for (i = 1; i <= NF; i++) bytes[count++] = $i }
    function little_endian(offset, width,   i, value) {
      for (i = width - 1; i >= 0; i--) value = 256 * value + bytes[offset + i]
      return value
    }'
  # ELF64 starts with 64 bytes, followed by a table of 56-byte program headers.
  layout=$(LC_ALL=C od -An -v -t u1 -N 64 "$binary" |
    awk -v machine="$machine" -v size="$size" "$decode_bytes"'
      END {
        if (count != 64 || bytes[0] != 127 || bytes[1] != 69 ||
            bytes[2] != 76 || bytes[3] != 70 || bytes[4] != 2 ||
            bytes[5] != 1 || bytes[6] != 1 || (bytes[7] != 0 && bytes[7] != 3)) exit 1
        type = little_endian(16, 2)
        offset = little_endian(32, 8)
        num = little_endian(56, 2)
        if ((type != 2 && type != 3) || little_endian(18, 2) != machine ||
            little_endian(54, 2) != 56 || num == 0 || num * 56 > 65536 ||
            offset < 64 || num * 56 > size - offset) exit 1
        printf "%.0f %d\n", offset, num * 56
      }') || return 1
  read -r offset table_size <<< "$layout"
  # The header can be valid even when the server only has part of the file.
  LC_ALL=C od -An -v -t u1 -j "$offset" -N "$table_size" "$binary" |
    awk -v size="$size" -v table_size="$table_size" "$decode_bytes"'
      END {
        if (count != table_size) exit 1
        for (header = 0; header < count; header += 56) {
          type = little_endian(header, 4)
          flags = little_endian(header + 4, 4)
          offset = little_endian(header + 8, 8)
          file_size = little_endian(header + 32, 8)
          if (type != 0 && file_size > 0 && (offset > size || file_size > size - offset)) exit 1
          if (type != 1) continue
          if (file_size > little_endian(header + 40, 8)) exit 1
          if (file_size > 0 && flags % 2 == 1) executable = 1
        }
        if (!executable) exit 1
      }'
}

is_usable_docker_runner_helper() {
  # The runtime copies the source into the sandbox with executable mode.
  [[ -r "$1" && -f "$1" ]] || return 1
  # A custom installer may also provide an executable script wrapper.
  [[ "$(LC_ALL=C od -An -v -t x1 -N 2 "$1" | tr -d '[:space:]')" == 2321 ]] ||
    is_linux_runner_binary "$1" "${2:-$ARCH}"
}

stage_docker_runner_binary() {
  local source="${SOURCE_DIR:-$PWD}"
  if [[ -n "$RUNNER_BUILD_SOURCE" ]]; then
    build_runner_binary linux "$RUNNER_BUILD_SOURCE" && is_linux_runner_binary "$TEMP_BINARY"
    return
  fi
  if download_runner_binary linux && is_linux_runner_binary "$TEMP_BINARY"; then
    return 0
  fi
  [[ -d "$source/cmd/agentflow-runner" ]] && command -v go >/dev/null 2>&1 &&
    build_runner_binary linux "$source" && is_linux_runner_binary "$TEMP_BINARY"
}

install_docker_runner_binary() {
  # A custom host runner may have a matching helper managed by its installer.
  # A per-OS download URL can replace the helper when it is the selected source.
  if [[ -n "$LOCAL_BINARY" || -n "$RUNNER_BUILD_SOURCE" ||
        ( "$DOWNLOAD_URL" != *"{os}"* && ( -n "$DOWNLOAD_URL" || -n "$SOURCE_DIR" ) ) ]] &&
      is_usable_docker_runner_helper "$DOCKER_RUNNER_BINARY"; then
    info "Giữ Linux Git/MCP helper của Runner tùy chỉnh:${DOCKER_RUNNER_BINARY}"
    return
  fi
  local helper_dir
  helper_dir=$(dirname "$DOCKER_RUNNER_BINARY")
  if [[ -d "$DOCKER_RUNNER_BINARY" || "$DOCKER_RUNNER_BINARY" -ef "$BINARY" ]] ||
     ! mkdir -p "$helper_dir" || ! TEMP_BINARY=$(mktemp "${helper_dir}/.agentflow-runner.XXXXXX"); then
    warn "Không thể chuẩn bị vị trí cài Linux Git/MCP helper:${DOCKER_RUNNER_BINARY}"
    return
  fi
  if stage_docker_runner_binary; then
    publish_runner_binary "$DOCKER_RUNNER_BINARY"
    return
  fi
  rm -f "$TEMP_BINARY"
  TEMP_BINARY=""
  warn "Không thể lấy Linux/${ARCH} Git/MCP helper hợp lệ; workspace Docker cần tệp này:${DOCKER_RUNNER_BINARY}"
}

TEMP_BINARY=""
STAGED_RUNNER=""
trap '[[ -z "$TEMP_BINARY" ]] || rm -f "$TEMP_BINARY"; [[ -z "$STAGED_RUNNER" ]] || rm -f "$STAGED_RUNNER"' EXIT
stage_runner_binary
STAGED_RUNNER="$TEMP_BINARY"
TEMP_BINARY=""

saved_runner_binary_pattern() {
  awk 'sub(/^AGENTFLOW_RUNNER_BINARY=/, "") { print; exit }' "$ENV_FILE"
}

normalize_runner_binary_pattern() {
  local pattern="$1" working_dir="$2"
  # Keep the template expansion in sync with runtime.DockerRunnerHelperPath.
  pattern="${pattern#"${pattern%%[![:space:]]*}"}"
  pattern="${pattern%"${pattern##*[![:space:]]}"}"
  if [[ "$pattern" == *"{os}"* && "$pattern" != /* ]]; then
    pattern="${working_dir%/}/$pattern"
  fi
  printf '%s\n' "$pattern"
}

installed_macos_runner_binary_pattern() {
  local pattern working_dir
  if [[ -f "$PLIST" ]] &&
     pattern=$(/usr/bin/plutil -extract EnvironmentVariables.AGENTFLOW_RUNNER_BINARY raw "$PLIST" 2>/dev/null); then
    working_dir=$(/usr/bin/plutil -extract WorkingDirectory raw "$PLIST" 2>/dev/null) || working_dir="/"
    normalize_runner_binary_pattern "$pattern" "${working_dir:-/}"
  else
    pattern=$(saved_runner_binary_pattern)
    normalize_runner_binary_pattern "$pattern" "$PWD"
  fi
}

configure_macos_docker_runner_helper() {
  local pattern
  pattern=$(normalize_runner_binary_pattern "${AGENTFLOW_RUNNER_BINARY-$1}" "$PWD")
  if [[ "${#runner_arches[@]}" -gt 1 && "$pattern" == *"{os}"* && "$pattern" != *"{arch}"* ]]; then
    fail "Runner macOS phổ dụng cần Linux Git/MCP helper cho từng kiến trúc; hãy thêm {arch} vào AGENTFLOW_RUNNER_BINARY"
  fi
  export AGENTFLOW_RUNNER_BINARY="$pattern"
}

macos_docker_runner_helper_path() {
  local target_arch="$1" pattern="$2" target="${BIN_DIR}/agentflow-runner-linux-${1}"
  if [[ "$pattern" == *"{os}"* ]]; then
    target="${pattern//\{os\}/linux}"
    target="${target//\{arch\}/$target_arch}"
  fi
  printf '%s\n' "$target"
}

canonical_helper_target() {
  local target="$1" dir
  dir=$(dirname "$target")
  (mkdir -p "$dir" && cd -P "$dir" && printf '%s/%s\n' "$PWD" "${target##*/}")
}

check_macos_helper_paths() {
  local host_target target resolved runner_arch previous_target="" previous_resolved=""
  host_target=$(canonical_helper_target "$BINARY")
  for runner_arch in "${runner_arches[@]}"; do
    target=$(macos_docker_runner_helper_path "$runner_arch" "$AGENTFLOW_RUNNER_BINARY")
    # Compare physical parents even on fresh installs, where -ef cannot
    # compare inodes yet. Unavailable helper destinations are warned about
    # by the installer when it tries to stage the companion.
    resolved=$(canonical_helper_target "$target" 2>/dev/null) || resolved=""
    if [[ "$target" -ef "$BINARY" ]] || [[ -n "$resolved" && "$resolved" == "$host_target" ]]; then
      fail "Đường dẫn Linux Git/MCP helper trùng với macOS Runner:${target}"
    fi
    if [[ -n "$previous_target" && "$target" -ef "$previous_target" ]] ||
       [[ -n "$resolved" && "$resolved" == "$previous_resolved" ]]; then
      fail "Đường dẫn Linux Git/MCP helper của hai kiến trúc trùng nhau; hãy dùng thư mục riêng cho mỗi kiến trúc"
    fi
    previous_target="$target"
    previous_resolved="$resolved"
  done
}

save_runner_binary_pattern() {
  [[ "$(saved_runner_binary_pattern)" != "$AGENTFLOW_RUNNER_BINARY" ]] || return 0
  local tmp
  tmp=$(mktemp "${RUNNER_HOME}/.env.XXXXXX")
  if ! { sed '/^AGENTFLOW_RUNNER_BINARY=/d' "$ENV_FILE" &&
         printf 'AGENTFLOW_RUNNER_BINARY=%s\n' "$AGENTFLOW_RUNNER_BINARY"; } > "$tmp" ||
     ! mv -f "$tmp" "$ENV_FILE"; then
    rm -f "$tmp"
    fail "Không thể lưu cấu hình đường dẫn Git/MCP helper"
  fi
}

if [[ "$OS" == "darwin" ]]; then
  read -r -a runner_arches <<< "$(macos_runner_arches "$STAGED_RUNNER")"
  required_arch="${runner_arches[0]}"
  previous_pattern=""
  require_replacement_helper=0
  if [[ "$UPGRADE" == "1" ]]; then
    previous_pattern=$(installed_macos_runner_binary_pattern)
    read -r -a previous_arches <<< "$(macos_runner_arches "$BINARY")"
    # The old universal binary may be running its Intel slice under Rosetta.
    for previous_arch in "${previous_arches[@]}"; do
      previous_helper=$(macos_docker_runner_helper_path "$previous_arch" "$previous_pattern")
      if [[ ! "$previous_helper" -ef "$BINARY" ]] &&
         is_usable_docker_runner_helper "$previous_helper" "$previous_arch"; then
        require_replacement_helper=1
        break
      fi
    done
  fi
  configure_macos_docker_runner_helper "$previous_pattern"
  check_macos_helper_paths
fi

install_gate_binary() {
  local target_os="$1" target_arch="$ARCH" optional="${2:-0}" target
  local src="${SOURCE_DIR:-$PWD}" error
  target="${GATE_BINARY_PATTERN//\{os\}/$target_os}"
  target="${target//\{arch\}/$target_arch}"
  info "Đang tải Gate MCP từ ${SERVER} (${target_os}/${target_arch})..."
  TEMP_BINARY=$(mktemp "${BIN_DIR}/.agentflow-gate-mcp.XXXXXX")
  if curl -fsSL "${SERVER}/runners/agentflow-gate-mcp?os=${target_os}&arch=${target_arch}" -o "$TEMP_BINARY" &&
     [[ -s "$TEMP_BINARY" ]]; then
    publish_runner_binary "$target"
    return
  fi
  if [[ ! -d "$src/cmd/agentflow-gate-mcp" ]]; then
    error="Nền tảng chưa cung cấp tệp nhị phân Gate MCP ${target_os}/${target_arch} và không tìm thấy mã nguồn cục bộ"
  elif ! command -v go >/dev/null 2>&1; then
    error="Chưa cài Go cục bộ, không thể biên dịch Gate MCP; hãy cấu hình AGENTFLOW_GATE_MCP_BINARY trên nền tảng"
  elif build_runner_binary "$target_os" "$src" agentflow-gate-mcp && [[ -s "$TEMP_BINARY" ]]; then
    publish_runner_binary "$target"
    return
  else
    error="Biên dịch mã nguồn Gate MCP ${target_os}/${target_arch} thất bại"
  fi
  rm -f "$TEMP_BINARY"
  TEMP_BINARY=""
  if [[ "$optional" == "1" ]]; then
    warn "$error"
  else
    fail "$error"
  fi
}

# Install the primary slice's companions before touching the optional slice.
if [[ "$OS" == "darwin" ]]; then
  for ARCH in "${runner_arches[@]}"; do
    DOCKER_RUNNER_BINARY=$(macos_docker_runner_helper_path "$ARCH" "$AGENTFLOW_RUNNER_BINARY")
    optional_gate=0
    [[ "$ARCH" == "$required_arch" ]] || optional_gate=1
    install_gate_binary darwin "$optional_gate"
    install_gate_binary linux "$optional_gate"
    install_docker_runner_binary
    if [[ "$ARCH" == "$required_arch" && "$require_replacement_helper" == "1" ]] &&
       ! is_usable_docker_runner_helper "$DOCKER_RUNNER_BINARY"; then
      fail "Thiếu Linux/${ARCH} Git/MCP helper (${DOCKER_RUNNER_BINARY}) cần cho nâng cấp; đã giữ Runner và dịch vụ hiện tại"
    fi
  done
else
  install_gate_binary "$OS"
fi

TEMP_BINARY="$STAGED_RUNNER"
STAGED_RUNNER=""
publish_runner_binary "$BINARY"

if [[ "$UPGRADE" == "1" ]]; then
  if [[ "$OS" == "darwin" ]]; then
    save_runner_binary_pattern
  fi
  if [[ "$OS" == "darwin" && -f "$PLIST" ]]; then
    if [[ "$AUTO_UPDATE" == "0" ]]; then
      arg_count=$(/usr/bin/plutil -extract ProgramArguments raw -expect array "$PLIST")
      if [[ "$arg_count" -eq 0 ]] ||
         [[ "$(/usr/bin/plutil -extract "ProgramArguments.$((arg_count - 1))" raw "$PLIST")" != "-auto-update=false" ]]; then
        /usr/bin/plutil -insert ProgramArguments -string -auto-update=false -append "$PLIST"
      fi
    fi
    if [[ "$AGENTFLOW_RUNNER_BINARY" == *"{os}"* ]]; then
      if ! /usr/bin/plutil -type EnvironmentVariables "$PLIST" >/dev/null 2>&1; then
        /usr/bin/plutil -insert EnvironmentVariables -dictionary "$PLIST"
      fi
      /usr/bin/plutil -replace EnvironmentVariables.AGENTFLOW_RUNNER_BINARY -string "$AGENTFLOW_RUNNER_BINARY" "$PLIST"
    elif /usr/bin/plutil -type EnvironmentVariables.AGENTFLOW_RUNNER_BINARY "$PLIST" >/dev/null 2>&1; then
      /usr/bin/plutil -remove EnvironmentVariables.AGENTFLOW_RUNNER_BINARY "$PLIST"
    fi
    launchctl unload "$PLIST"
    launchctl load "$PLIST"
    info "Đã nâng cấp tại chỗ và khởi động lại dịch vụ launchd; giữ nguyên liên kết máy và workspace"
  elif [[ "$OS" == "linux" && -f "$UNIT" ]] && linux_has_systemd; then
    require_systemd_user_bus
    systemctl --user restart agentflow-runner.service
    info "Đã nâng cấp tại chỗ và khởi động lại dịch vụ systemd; giữ nguyên liên kết máy và workspace"
  elif [[ "$OS" == "linux" && -x "$BACKGROUND_SCRIPT" ]]; then
    restart_background_runner
  else
    info "Đã nâng cấp runner tại chỗ; hãy khởi động lại tiến trình cũ đang chạy trực tiếp để dùng bản mới"
  fi
  exit 0
fi

# ---------- 2. 写入配置 ----------
mkdir -p "$RUNNER_HOME" "${WORKSPACE_ROOT:-$RUNNER_HOME/workspace}"
chmod 700 "$RUNNER_HOME"
cat > "$ENV_FILE" <<EOF
AGENTFLOW_SERVER_URL=${SERVER}
AGENTFLOW_RUNNER_BOOTSTRAP_TOKEN=${TOKEN}
AGENTFLOW_RUNNER_NAME=${NAME:-$(hostname)}
AGENTFLOW_RUNNER_CONCURRENCY=${CONCURRENCY}
AGENTFLOW_GATE_MCP_BINARY=${GATE_BINARY_PATTERN}
AGENTFLOW_RUNNER_BINARY=${AGENTFLOW_RUNNER_BINARY:-}
EOF
if [[ -n "$WORKSPACE_ROOT" ]]; then
  printf 'AGENTFLOW_RUNNER_WORKSPACE=%s\n' "$WORKSPACE_ROOT" >> "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"
info "Đã ghi cấu hình vào ${ENV_FILE} (quyền 600)"
export AGENTFLOW_GATE_MCP_BINARY="$GATE_BINARY_PATTERN"

# ---------- 3. Đăng ký / Khởi động ----------
RUN_ARGS=(-server "$SERVER" -token "$TOKEN" -name "${NAME:-$(hostname)}" -concurrency "$CONCURRENCY" -state "$STATE_FILE")
if [[ -n "$WORKSPACE_ROOT" ]]; then
  RUN_ARGS+=(--workspace "$WORKSPACE_ROOT")
fi
if [[ "$AUTO_UPDATE" == "0" ]]; then
  RUN_ARGS+=(-auto-update=false)
fi
RUNNER_LAUNCH=("$BINARY")
if [[ "$OS" == "darwin" && "${#runner_arches[@]}" -gt 1 ]]; then
  # Use the required native slice for foreground and manual starts, even
  # when the shell runs under Rosetta and the optional amd64 files are absent.
  RUNNER_LAUNCH=(/usr/bin/arch -arm64 "$BINARY")
fi

# PATH hiện tại của người dùng: môi trường dịch vụ launchd/systemd chỉ có /usr/bin:/bin, không chứa
# các thư mục cài CLI như ~/.local/bin, Homebrew, nvm nên phải truyền vào tường minh.
USER_PATH="${PATH}"

if [[ "$NO_START" == "1" ]]; then
  info "Đã cài và cấu hình xong (--no-start, chưa khởi động). Khởi động thủ công:"
  runner_command=""
  if [[ "${AGENTFLOW_RUNNER_BINARY:-}" == *"{os}"* ]]; then
    runner_command="AGENTFLOW_RUNNER_BINARY=$(shell_quote "$AGENTFLOW_RUNNER_BINARY") "
  fi
  for arg in "${RUNNER_LAUNCH[@]}" "${RUN_ARGS[@]}"; do
    runner_command+="$(shell_quote "$arg") "
  done
  info "  ${runner_command% }"
  info "Chạy thường trực: thêm --service rồi chạy lại tập lệnh; gỡ: thêm --uninstall (--purge xóa toàn bộ cấu hình)"
elif [[ "$INSTALL_SERVICE" == "1" ]]; then
  if [[ "$OS" == "darwin" ]]; then
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.agentflow.runner</string>
  <key>ProgramArguments</key><array>
    <string>$(xml_escape "$BINARY")</string>
EOF
    for arg in "${RUN_ARGS[@]}"; do printf '    <string>%s</string>\n' "$(xml_escape "$arg")" >> "$PLIST"; done
    cat >> "$PLIST" <<EOF
  </array>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>$(xml_escape "$USER_PATH")</string>
    <key>AGENTFLOW_GATE_MCP_BINARY</key><string>$(xml_escape "$GATE_BINARY_PATTERN")</string>
    <key>AGENTFLOW_RUNNER_BINARY</key><string>$(xml_escape "$AGENTFLOW_RUNNER_BINARY")</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$(xml_escape "$RUNNER_HOME")/runner.log</string>
  <key>StandardErrorPath</key><string>$(xml_escape "$RUNNER_HOME")/runner.log</string>
</dict></plist>
EOF
    launchctl unload "$PLIST" >/dev/null 2>&1 || true
    launchctl load "$PLIST"
    info "Đã cài và khởi động dịch vụ launchd (nhật ký: ${RUNNER_HOME}/runner.log）"
  elif linux_has_systemd; then
    mkdir -p "$(dirname "$UNIT")"
    {
      echo "[Unit]"
      echo "Description=AgentFlow CLI Runner"
      echo "After=network-online.target"
      echo ""
      echo "[Service]"
      echo "Environment=PATH=${USER_PATH}"
      echo "Environment=AGENTFLOW_GATE_MCP_BINARY=${GATE_BINARY_PATTERN}"
      printf 'ExecStart=%s' "$(systemd_exec_arg "$BINARY")"
      for arg in "${RUN_ARGS[@]}"; do printf ' %s' "$(systemd_exec_arg "$arg")"; done
      echo ""
      echo "Restart=always"
      echo "RestartSec=5"
      echo ""
      echo "[Install]"
      echo "WantedBy=default.target"
    } > "$UNIT"
    require_systemd_user_bus
    systemctl --user daemon-reload
    systemctl --user enable agentflow-runner.service
    systemctl --user restart agentflow-runner.service
    info "Đã cài và khởi động dịch vụ systemd (xem nhật ký bằng journalctl --user -u agentflow-runner -f)"
  else
    start_background_runner
  fi
  info "卸载方式：curl -fsSL $(shell_quote "${SERVER}/runners/install.sh") | bash -s -- --uninstall"
else
  info "Đang chạy agentflow-runner trực tiếp (Ctrl+C để dừng; thêm --service để chạy thường trực)..."
  exec "${RUNNER_LAUNCH[@]}" "${RUN_ARGS[@]}"
fi
