import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { Box, Button, Divider, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

export default function AppPage({
  title,
  eyebrow,
  backLabel = "返回",
  onBack,
  headerAction,
  footer,
  children,
  className,
}: {
  title: string;
  eyebrow?: string;
  backLabel?: string;
  onBack?: () => void;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Box
      aria-label={title}
      className={className}
      component="main"
      sx={{ display: "flex", flexDirection: "column", height: "100dvh", overflow: "hidden" }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", minHeight: 64, px: 2 }}>
        <Box sx={{ flex: 1 }}>
          {eyebrow && (
            <Typography color="text.secondary" component="div" variant="overline">
              {eyebrow}
            </Typography>
          )}
          <Typography component="h1" variant="h6">
            {title}
          </Typography>
        </Box>
        {onBack && (
          <Button aria-label={backLabel} onClick={onBack} startIcon={<ArrowBackIcon />}>
            {backLabel}
          </Button>
        )}
        {headerAction}
      </Stack>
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
        <Box sx={{ borderTop: 1, borderColor: "divider", p: 2 }}>
          <Box sx={{ maxWidth: 960, mx: "auto", width: "100%" }}>{footer}</Box>
        </Box>
      )}
    </Box>
  );
}
