import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  TextField,
} from "@mui/material";
import { useEffect, useState } from "react";
import type { RecordFieldOption } from "../types/app";
import { useAppFeedback } from "./AppFeedback";

export default function RecordFieldOptionEditorDialog({
  open,
  option,
  onClose,
  onSubmit,
}: {
  open: boolean;
  option?: RecordFieldOption;
  onClose: () => void;
  onSubmit: (input: { optionKey?: string; label: string; isDefault: boolean }) => Promise<void>;
}) {
  const { showSnackbar } = useAppFeedback();
  const [optionKey, setOptionKey] = useState(option?.optionKey ?? "");
  const [label, setLabel] = useState(option?.label ?? "");
  const [isDefault, setIsDefault] = useState(option?.isDefault ?? false);
  const [error, setError] = useState("");
  const [labelError, setLabelError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOptionKey(option?.optionKey ?? "");
    setLabel(option?.label ?? "");
    setIsDefault(option?.isDefault ?? false);
    setError("");
    setLabelError(false);
  }, [open, option]);

  async function save(): Promise<void> {
    if (!label.trim()) {
      setError("请填写选项名称");
      setLabelError(true);
      return;
    }
    setSaving(true);
    setError("");
    setLabelError(false);
    try {
      await onSubmit({
        ...(optionKey.trim() ? { optionKey: optionKey.trim() } : {}),
        label: label.trim(),
        isDefault,
      });
    } catch (cause) {
      showSnackbar(cause instanceof Error ? cause.message : "选项保存失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog fullWidth maxWidth="xs" onClose={saving ? undefined : onClose} open={open}>
      <DialogTitle>{option ? "编辑字典选项" : "新增字典选项"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            error={labelError}
            fullWidth
            helperText={labelError ? error : undefined}
            label="选项名称"
            onChange={(event) => {
              setLabel(event.target.value);
              setError("");
              setLabelError(false);
            }}
            required
            value={label}
          />
          <TextField
            fullWidth
            helperText="留空时由系统生成"
            label="选项标识"
            onChange={(event) => setOptionKey(event.target.value)}
            value={optionKey}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={isDefault}
                onChange={(event) => setIsDefault(event.target.checked)}
              />
            }
            label="设为默认选项"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>
          取消
        </Button>
        <Button disabled={saving} onClick={() => void save()} variant="contained">
          {saving ? "保存中…" : "保存选项"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
