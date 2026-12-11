import { Box, TextField } from "@mui/material";
import { Controller } from "react-hook-form";
import { isValidEmail } from "../utils/validators";

const stableValidationFieldSx = {
  position: "relative",
  "& .MuiFormHelperText-root": {
    position: "absolute",
    top: "100%",
    left: 0,
    mt: "3px",
    mx: 0,
    lineHeight: 1.25,
  },
};

export default function ValidatedEmailField({
  control,
  name = "email",
  label = "Email",
  required = true,
  floatingLabelSx,
  sx,
  helperText = "",
  externalError = false,
  autoComplete = "email",
  onFieldChange,
  onFieldBlur,
  inputProps,
  containerSx,
}) {
  return (
    <Box
      sx={{
        width: "100%",
        minWidth: 0,
        minHeight: { xs: 82, sm: 72 },
        ...containerSx,
      }}
    >
      <Controller
        name={name}
        control={control}
        rules={{
          ...(required ? { required: "Email is required" } : {}),
          validate: (value) => (!required && !value) || isValidEmail(value),
        }}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            fullWidth
            label={label}
            type="email"
            variant="standard"
            required={required}
            autoComplete={autoComplete}
            sx={{ ...stableValidationFieldSx, ...sx }}
            InputLabelProps={{ sx: floatingLabelSx }}
            inputProps={{ maxLength: 254, ...inputProps }}
            error={!!fieldState.error || externalError}
            helperText={fieldState.error?.message || helperText}
            onChange={(event) =>
              onFieldChange
                ? onFieldChange(event, field.onChange)
                : field.onChange(event)
            }
            onBlur={(event) => {
              field.onBlur();
              onFieldBlur?.(event, field.onChange);
            }}
          />
        )}
      />
    </Box>
  );
}
