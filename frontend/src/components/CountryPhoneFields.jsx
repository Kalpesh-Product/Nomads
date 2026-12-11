import { useMemo } from "react";
import { Box, MenuItem, TextField } from "@mui/material";
import { Controller, useWatch } from "react-hook-form";
import { Country } from "country-state-city";
import {
  isPhoneNumberTooLong,
  isValidPhoneForCallingCode,
  normalizeCallingCode,
  phoneDigitsOnly,
} from "../utils/validators";

const getFlagIconUrl = (isoCode) =>
  `https://flagcdn.com/24x18/${isoCode.toLowerCase()}.png`;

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

export default function CountryPhoneFields({
  control,
  setValue,
  codeName = "contactCode",
  numberName = "contactNumber",
  codeLabel = "Code",
  numberLabel = "Phone Number",
  required = true,
  floatingLabelSx,
  fieldSx,
  codeSx,
  numberSx,
  containerSx,
}) {
  const callingCode = useWatch({ control, name: codeName });
  const options = useMemo(() => {
    const seen = new Set();
    return Country.getAllCountries()
      .map((country) => ({
        code: normalizeCallingCode(country.phonecode),
        isoCode: country.isoCode,
        name: country.name,
      }))
      .filter((option) => {
        if (!option.code || seen.has(option.code)) return false;
        seen.add(option.code);
        return true;
      })
      .sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1)));
  }, []);

  return (
    <Box
      sx={{
        display: "flex",
        gap: 2,
        width: "100%",
        minHeight: { xs: 82, sm: 72 },
        alignItems: "flex-start",
        ...containerSx,
      }}
    >
      <Controller
        name={codeName}
        control={control}
        rules={required ? { required: "Code is required" } : undefined}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            select
            label={codeLabel}
            variant="standard"
            required={required}
            error={!!fieldState.error}
            helperText={fieldState.error?.message}
            InputLabelProps={{ sx: floatingLabelSx }}
            sx={{
              ...stableValidationFieldSx,
              ...fieldSx,
              minWidth: 100,
              maxWidth: 140,
              ...codeSx,
            }}
            SelectProps={{
              renderValue: (value) => {
                const selected = options.find((option) => option.code === value);
                if (!selected) return value;
                return (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <Box
                      component="img"
                      src={getFlagIconUrl(selected.isoCode)}
                      alt=""
                      aria-hidden="true"
                      sx={{ width: 18, height: 13, flexShrink: 0 }}
                    />
                    <span>{selected.code}</span>
                  </Box>
                );
              },
            }}
            onChange={(event) => {
              field.onChange(event);
              setValue(numberName, "", {
                shouldDirty: true,
                shouldTouch: true,
                shouldValidate: false,
              });
            }}
          >
            {options.map((option) => (
              <MenuItem key={option.isoCode} value={option.code}>
                <Box
                  component="img"
                  src={getFlagIconUrl(option.isoCode)}
                  alt=""
                  aria-hidden="true"
                  sx={{ width: 18, height: 13, mr: 1, flexShrink: 0 }}
                  loading="lazy"
                />
                <span>{option.code} {option.name}</span>
              </MenuItem>
            ))}
          </TextField>
        )}
      />

      <Controller
        name={numberName}
        control={control}
        rules={{
          ...(required ? { required: "Phone number is required" } : {}),
          validate: (value) =>
            (!required && !value) || isValidPhoneForCallingCode(value, callingCode),
        }}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            fullWidth
            type="tel"
            label={numberLabel}
            variant="standard"
            required={required}
            error={!!fieldState.error}
            helperText={fieldState.error?.message}
            InputLabelProps={{ sx: floatingLabelSx }}
            inputProps={{ inputMode: "numeric", autoComplete: "tel-national" }}
            sx={{
              ...stableValidationFieldSx,
              ...fieldSx,
              flex: 1,
              ...numberSx,
            }}
            onChange={(event) => {
              const digits = phoneDigitsOnly(event.target.value);
              if (!isPhoneNumberTooLong(callingCode, digits)) {
                field.onChange(digits);
              }
            }}
          />
        )}
      />
    </Box>
  );
}
