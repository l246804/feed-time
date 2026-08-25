import { Alert, Snackbar, type AlertColor, type SnackbarCloseReason } from "@mui/material";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface Feedback {
  message: string;
  severity: AlertColor;
}

interface FeedbackContextValue {
  showSnackbar: (message: string, severity?: AlertColor) => void;
}

const defaultFeedback: FeedbackContextValue = { showSnackbar: () => undefined };
const FeedbackContext = createContext<FeedbackContextValue>(defaultFeedback);

export function AppFeedbackProvider({ children }: { children: ReactNode }) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const showSnackbar = useCallback((message: string, severity: AlertColor = "info"): void => {
    setFeedback({ message, severity });
  }, []);

  const value = useMemo(() => ({ showSnackbar }), [showSnackbar]);
  const close = (_event?: Event | React.SyntheticEvent, reason?: SnackbarCloseReason): void => {
    if (reason === "clickaway") return;
    setFeedback(null);
  };

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <Snackbar
        anchorOrigin={{ horizontal: "center", vertical: "top" }}
        autoHideDuration={3500}
        onClose={close}
        open={feedback !== null}
      >
        <Alert onClose={close} severity={feedback?.severity ?? "info"} variant="filled">
          {feedback?.message}
        </Alert>
      </Snackbar>
    </FeedbackContext.Provider>
  );
}

export function useAppFeedback(): FeedbackContextValue {
  return useContext(FeedbackContext);
}
