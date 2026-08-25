import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
} from "@mui/material";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, createRecordType } from "../api";
import { useAppFeedback } from "./AppFeedback";
import RecordTypeIcon, { RECORD_TYPE_ICON_OPTIONS } from "./RecordTypeIcon";
import type { RecordTypeDefinition, Session } from "../types/app";

export default function RecordTypeCreateDialog({
  open,
  session,
  onClose,
  onSaved,
}: {
  open: boolean;
  session: Session;
  onClose: () => void;
  onSaved: (recordType: RecordTypeDefinition) => void;
}) {
  const { showSnackbar } = useAppFeedback();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setIcon("");
    setError("");
    setNameError(false);
  }, [open]);

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("请填写类型名称");
      setNameError(true);
      return;
    }
    setSaving(true);
    setError("");
    setNameError(false);
    try {
      const saved = await createRecordType(session.householdId, {
        name: trimmedName,
        ...(icon ? { icon } : {}),
        fields: [],
      });
      onSaved(saved);
    } catch (cause) {
      showSnackbar(
        cause instanceof ApiError ? cause.message : "记录类型保存失败，请稍后重试",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog fullWidth maxWidth="xs" onClose={saving ? undefined : onClose} open={open}>
      <DialogTitle>新增记录类型</DialogTitle>
      <Box component="form" noValidate onSubmit={(event) => void save(event)}>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              autoFocus
              error={nameError}
              fullWidth
              helperText={nameError ? error : undefined}
              label="类型名称"
              onChange={(event) => {
                setName(event.target.value);
                setError("");
                setNameError(false);
              }}
              required
              slotProps={{ htmlInput: { maxLength: 40 } }}
              value={name}
            />
            <FormControl fullWidth>
              <InputLabel id="record-type-create-icon-label">图标</InputLabel>
              <Select
                label="图标"
                labelId="record-type-create-icon-label"
                onChange={(event) => setIcon(event.target.value)}
                renderValue={(value) => {
                  const selected = RECORD_TYPE_ICON_OPTIONS.find(
                    (option) => option.value === value,
                  );
                  return (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <RecordTypeIcon fontSize="small" icon={String(value)} />
                      <span>{selected?.label ?? "默认"}</span>
                    </Stack>
                  );
                }}
                value={icon}
              >
                <MenuItem value="">默认</MenuItem>
                {RECORD_TYPE_ICON_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <RecordTypeIcon fontSize="small" icon={option.value} />
                      <span>{option.label}</span>
                    </Stack>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button disabled={saving} type="submit" variant="contained">
            {saving ? "保存中…" : "保存"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
