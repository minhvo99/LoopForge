import React, { useEffect, useRef, useState } from "react";
import { SelectMenu } from "./ui";
import HarnessIcon from "./HarnessIcon";
import { displayCopy, isEnglishUI, uiText } from "./display-copy.js";
import "./sandbox-picker.css";

const SANDBOX_KINDS = ["docker", "native"];
const SANDBOX_KIND_LABELS = {
  docker: "Docker",
  native: "Cách ly hệ thống nhẹ",
};

export function sandboxDriverPresentation(driver) {
  if (driver === "" || driver === "docker") return { label: SANDBOX_KIND_LABELS.docker, icon: "sandbox-container" };
  if (["native", "seatbelt", "bwrap"].includes(driver)) return { label: SANDBOX_KIND_LABELS.native, icon: "sandbox-shield" };
  return { label: driver || "Loại không xác định", icon: "terminal" };
}

function sandboxKind(sandbox) {
  return !sandbox.driver || sandbox.driver === "docker" ? "docker" : "native";
}

function sandboxDisplayName(sandbox) {
  const name = sandbox?.name || sandbox?.id;
  if (sandbox?.id === "generic-docker" && (name === "Docker 隔离沙箱" || name === "通用后端容器沙箱")) {
    if (isEnglishUI()) return "Docker sandbox";
    const translated = displayCopy("Docker 隔离沙箱");
    return translated !== "Docker 隔离沙箱" ? translated : name;
  }
  return name;
}

export function conversationSandboxOptions(sandboxes, project, selected = "") {
  const available = (sandboxes || [])
    .filter((s) => s.projectId === project?.id || s.shared)
    .sort((a, b) => SANDBOX_KINDS.indexOf(sandboxKind(a)) - SANDBOX_KINDS.indexOf(sandboxKind(b)));
  const options = [
    { value: "", label: "Để Agent lựa chọn" },
    ...available.map((s) => ({ value: s.id, label: sandboxDisplayName(s), kind: sandboxKind(s) })),
  ];
  if (selected && !available.some((s) => s.id === selected)) {
    options.push({
      value: selected,
      label: uiText(`Môi trường không còn nữa · ${selected}`, `Environment unavailable · ${selected}`),
      disabled: true,
    });
  }
  return options;
}

export default function SandboxPicker({ chat, onCreate }) {
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const disabled = !!(
    chat.busy ||
    chat.sandboxBusy ||
    chat.readOnly
  );
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  if (!chat.projectId) return null;
  if (chat.sandboxLocked) {
    return (
      <span
        className="sandbox-context sandbox-fixed"
        title="Phiên tác vụ sử dụng môi trường thực thi của tác vụ."
      >
        <HarnessIcon name="lock" size={12} interactive={false} />
        <span data-i18n-skip={chat.workspaceSandbox?.name ? "" : undefined}>
          {sandboxDisplayName(chat.workspaceSandbox) || "Môi trường thực thi tác vụ"}
        </span>
      </span>
    );
  }
  const project = chat.projects.find((p) => p.id === chat.projectId);
  const options = conversationSandboxOptions(
    chat.sandboxes,
    project,
    chat.sandboxProfileId,
  );
  const selected = options.find((o) => o.value === chat.sandboxProfileId);
  const label = selected?.label || options[0].label;
  const named = !!(selected?.value && !selected.disabled);
  const menuOptions = options
    .filter((o) => !o.disabled)
    .map((o) => ({
      id: o.value,
      label: o.label,
      system: !o.value,
      description: o.value ? SANDBOX_KIND_LABELS[o.kind] : "Sandbox và tác vụ ưa thích trong cài đặt trợ lý AI cần được chọn tự động",
      icon: o.value ? "terminal" : "folder",
    }));
  return (
    <span className="menu-anchor sandbox-context" title={label} data-i18n-skip-attrs={named ? "title" : undefined}>
      <button
        ref={trigger}
        type="button"
        className="context-pill sandbox-picker"
        aria-label={`Môi trường hoạt động:${label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <HarnessIcon name="terminal" size={13} interactive={false} />
        <span data-i18n-skip={named ? "" : undefined}>{label}</span>
        <HarnessIcon name="chevron-down" size={12} interactive={false} />
      </button>
      <SelectMenu
        open={open}
        label="Sandbox"
        value={chat.sandboxProfileId || ""}
        options={menuOptions}
        onSelect={(id) => void chat.selectSandbox(id)}
        onClose={() => setOpen(false)}
        anchorRef={trigger}
        searchable
        actions={
          onCreate
            ? [
                {
                  id: "new-sandbox",
                  label: "Thêm sandbox mới",
                  icon: "plus",
                  onSelect: onCreate,
                },
              ]
            : []
        }
      />
    </span>
  );
}
