import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { IconButton, InputAdornment, TextField } from "@mui/material";
import type { OutlinedTextFieldProps } from "@mui/material/TextField";
import type { SxProps, Theme } from "@mui/material/styles";

export type NumberFieldProps = Omit<
  OutlinedTextFieldProps,
  "onChange" | "slotProps" | "type" | "value" | "variant"
> & {
  max?: number;
  min?: number;
  onChange: (value: string) => void;
  step?: number | "any";
  value?: number | string;
};

function decimalPlaces(step: number): number {
  const text = String(step);
  const decimalIndex = text.indexOf(".");
  return decimalIndex === -1 ? 0 : text.length - decimalIndex - 1;
}

function formatNumber(value: number, step: number): string {
  return String(Number(value.toFixed(decimalPlaces(step))));
}

export default function NumberField({
  label,
  max,
  min,
  onChange,
  step = 1,
  value,
  ...props
}: NumberFieldProps) {
  const increment = typeof step === "number" && step > 0 ? step : 1;
  const accessibleLabel = typeof label === "string" ? label : "数值";
  const spinnerSx: SxProps<Theme> = {
    "& input[type=number]": { MozAppearance: "textfield" },
    "& input[type=number]::-webkit-inner-spin-button, & input[type=number]::-webkit-outer-spin-button":
      {
        WebkitAppearance: "none",
        margin: 0,
      },
  };
  const composedSx: SxProps<Theme> = props.sx
    ? Array.isArray(props.sx)
      ? [...props.sx, spinnerSx]
      : [props.sx, spinnerSx]
    : spinnerSx;

  function adjust(direction: -1 | 1): void {
    if (value === "" && direction < 0) return;
    const current = Number(value);
    const next = (Number.isFinite(current) ? current : 0) + direction * increment;
    const bounded = Math.min(
      max ?? Number.POSITIVE_INFINITY,
      Math.max(min ?? Number.NEGATIVE_INFINITY, next),
    );
    onChange(formatNumber(bounded, increment));
  }

  return (
    <TextField
      {...props}
      fullWidth={props.fullWidth ?? true}
      inputMode="decimal"
      label={label}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{
        htmlInput: { max, min, step },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label={`${accessibleLabel}增加`}
                disabled={props.disabled}
                edge="end"
                onClick={() => adjust(1)}
                size="small"
                type="button"
              >
                <AddIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ),
          startAdornment: (
            <InputAdornment position="start">
              <IconButton
                aria-label={`${accessibleLabel}减少`}
                disabled={props.disabled}
                edge="start"
                onClick={() => adjust(-1)}
                size="small"
                type="button"
              >
                <RemoveIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
      sx={composedSx}
      type="number"
      value={value ?? ""}
      variant="outlined"
    />
  );
}
