import Swal from "sweetalert2";

const baseOptions = {
  allowOutsideClick: true,
  allowEscapeKey: true,
  backdrop: true,
  heightAuto: false,
};

export const showSuccessAlert = (message, options = {}) =>
  Swal.fire({
    ...baseOptions,
    icon: "success",
    title: options.title || "Success",
    text: message,
    showConfirmButton: false,
    timer: options.timer || 2500,
    timerProgressBar: true,
    customClass: {
      popup: "swal2-popup--rounded",
      title: ["swal2-title--serif", options.titleClassName]
        .filter(Boolean)
        .join(" "),
      htmlContainer: options.textClassName,
    },
  });

export const showErrorAlert = (message) =>
  Swal.fire({
    ...baseOptions,
    icon: "error",
    title: "Error",
    text: message,
    confirmButtonText: "OK",
    buttonsStyling: false,
    customClass: {
      confirmButton: "swal2-confirm swal2-confirm--gray",
      popup: "swal2-popup--rounded",
      title: "swal2-title--serif",
    },
  });

export const showInfoAlert = (title, message) =>
  Swal.fire({
    ...baseOptions,
    icon: "info",
    title,
    text: message,
    confirmButtonText: "Got it",
    buttonsStyling: false,
    customClass: {
      confirmButton: "swal2-confirm swal2-confirm--gray",
      popup: "swal2-popup--rounded",
      title: "swal2-title--serif",
    },
  });

export default {
  showSuccessAlert,
  showErrorAlert,
  showInfoAlert,
};
