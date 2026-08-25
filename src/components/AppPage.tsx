import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { AppBar, Box, Button, Divider, Toolbar, Typography } from "@mui/material";
import type { ReactNode } from "react";

export default function AppPage({
  title,
  eyebrow,
  backLabel = "返回",
  onBack,
  headerAction,
  footer,
  children,
}: {
  title: string;
  eyebrow?: string;
  backLabel?: string;
  onBack?: () => void;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box
      aria-label={title}
      component="main"
      sx={{ display: "flex", flexDirection: "column", height: "100dvh", overflow: "hidden" }}
    >
      <AppBar position="static">
        <Toolbar sx={{ gap: 1 }}>
          {onBack && (
            <Button
              aria-label={backLabel}
              color="inherit"
              onClick={onBack}
              startIcon={<ArrowBackIcon />}
            >
              {backLabel}
            </Button>
          )}
          <Box sx={{ flex: 1 }}>
            {eyebrow && (
              <Typography component="div" sx={{ opacity: 0.8 }} variant="overline">
                {eyebrow}
              </Typography>
            )}
            <Typography component="h1" variant="h6">
              {title}
            </Typography>
          </Box>
          {headerAction}
        </Toolbar>
      </AppBar>
      <Divider />
      <Box
        aria-label={`${title}内容`}
        data-page-scroll
        role="region"
        tabIndex={0}
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: { xs: 2, sm: 3 }, py: 3 }}
      >
        <Box sx={{ maxWidth: 960, mx: "auto", width: "100%" }}>{children}</Box>
      </Box>
      {footer && (
        <Box component="footer" sx={{ borderTop: 1, borderColor: "divider", p: 2 }}>
          <Box sx={{ maxWidth: 960, mx: "auto", width: "100%" }}>{footer}</Box>
        </Box>
      )}
    </Box>
  );
}
