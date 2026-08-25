import { CssBaseline } from "@mui/material";
import { zhCN as materialZhCN } from "@mui/material/locale";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { zhCN as pickersZhCN } from "@mui/x-date-pickers/locales";
import "dayjs/locale/zh-cn";
import type { ReactNode } from "react";
import { AppFeedbackProvider } from "./components/AppFeedback";

const appTheme = createTheme(
  {
    cssVariables: { colorSchemeSelector: "data-mui-color-scheme" },
    colorSchemes: {
      light: true,
      dark: true,
    },
    components: {
      MuiFormControl: {
        defaultProps: {
          variant: "outlined",
        },
      },
      MuiInputLabel: {
        defaultProps: {
          shrink: true,
        },
      },
      MuiSelect: {
        defaultProps: {
          displayEmpty: true,
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: "outlined",
        },
      },
    },
  },
  materialZhCN,
);

export default function AppThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      defaultMode="system"
      disableTransitionOnChange
      modeStorageKey="feedtime.theme"
      theme={appTheme}
    >
      <CssBaseline />
      <AppFeedbackProvider>
        <LocalizationProvider
          adapterLocale="zh-cn"
          dateAdapter={AdapterDayjs}
          localeText={pickersZhCN.components.MuiLocalizationProvider.defaultProps.localeText}
        >
          {children}
        </LocalizationProvider>
      </AppFeedbackProvider>
    </ThemeProvider>
  );
}
