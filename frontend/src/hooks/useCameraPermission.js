import { useState, useEffect, useCallback, useRef } from "react";

/**
 * Custom hook to monitor and manage browser camera permissions,
 * secure context availability, and video input device enumeration.
 */
export default function useCameraPermission() {
  const [status, setStatus] = useState("checking"); // 'checking' | 'granted' | 'prompt' | 'denied' | 'unsupported' | 'insecure'
  const [errorInfo, setErrorInfo] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const permissionStatusRef = useRef(null);

  const isSecure = typeof window !== "undefined" && (window.isSecureContext ?? true);
  const isSupported =
    typeof navigator !== "undefined" &&
    !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  // Helper to enumerate connected camera hardware (labels available only after permission granted)
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = allDevices
        .filter((d) => d.kind === "videoinput")
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${index + 1}`,
          groupId: d.groupId,
        }));
      setDevices(videoDevices);
      if (videoDevices.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(videoDevices[0].deviceId);
      }
    } catch {
      // Device enumeration failure is non-fatal
    }
  }, [selectedDeviceId]);

  // Query native browser Permissions API
  const checkPermission = useCallback(async () => {
    if (!isSecure) {
      setStatus("insecure");
      setErrorInfo({
        type: "SecurityError",
        message: "Camera requires a secure HTTPS connection.",
        action: "Please access this portal using HTTPS or localhost.",
      });
      return "insecure";
    }

    if (!isSupported) {
      setStatus("unsupported");
      setErrorInfo({
        type: "Unsupported",
        message: "Your browser does not support camera access.",
        action: "Please use a modern browser such as Chrome, Edge, Safari, or Firefox.",
      });
      return "unsupported";
    }

    try {
      if (navigator.permissions && navigator.permissions.query) {
        const perm = await navigator.permissions.query({ name: "camera" });
        permissionStatusRef.current = perm;
        setStatus(perm.state); // 'granted' | 'prompt' | 'denied'

        if (perm.state === "granted") {
          setErrorInfo(null);
          refreshDevices();
        } else if (perm.state === "denied") {
          setErrorInfo({
            type: "NotAllowedError",
            message: "Camera access is blocked in your browser settings.",
            action: "Click the lock icon in the browser address bar to allow camera access.",
          });
        }

        // Listen for user changing permission in address bar
        perm.onchange = () => {
          setStatus(perm.state);
          if (perm.state === "granted") {
            setErrorInfo(null);
            refreshDevices();
          } else if (perm.state === "denied") {
            setErrorInfo({
              type: "NotAllowedError",
              message: "Camera access is blocked in your browser settings.",
              action: "Click the lock icon in the browser address bar to allow camera access.",
            });
          }
        };
        return perm.state;
      }
    } catch {
      // Some browsers (e.g. older Safari) throw or don't support query({ name: 'camera' })
    }

    // Fallback if permissions.query is not implemented for camera
    setStatus("prompt");
    return "prompt";
  }, [isSecure, isSupported, refreshDevices]);

  // Explicit user-triggered permission request
  const requestPermission = useCallback(async () => {
    if (!isSecure) {
      setStatus("insecure");
      return false;
    }
    if (!isSupported) {
      setStatus("unsupported");
      return false;
    }

    try {
      setErrorInfo(null);
      const testStream = await navigator.mediaDevices.getUserMedia({
        video: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
        audio: false,
      });

      // Stop test stream immediately once permission is verified
      testStream.getTracks().forEach((track) => track.stop());

      setStatus("granted");
      setErrorInfo(null);
      await refreshDevices();
      return true;
    } catch (err) {
      let parsedError = {
        type: err.name || "UnknownError",
        message: err.message || "Failed to access camera",
        action: "Please verify camera settings and retry.",
      };

      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setStatus("denied");
        parsedError = {
          type: "NotAllowedError",
          message: "Camera permission was denied.",
          action: "Click the lock or camera icon in your browser address bar, set Camera to 'Allow', then refresh.",
        };
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setStatus("prompt");
        parsedError = {
          type: "NotFoundError",
          message: "No video camera detected on this machine.",
          action: "Please connect an external webcam or use a device with an integrated camera.",
        };
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setStatus("prompt");
        parsedError = {
          type: "NotReadableError",
          message: "Camera is currently held by another program.",
          action: "Close Zoom, Teams, Google Meet, or other camera tabs, then try again.",
        };
      } else if (err.name === "OverconstrainedError") {
        setStatus("prompt");
        parsedError = {
          type: "OverconstrainedError",
          message: "Selected camera constraints could not be satisfied.",
          action: "Try selecting a different camera or standard default resolution.",
        };
      }

      setErrorInfo(parsedError);
      return false;
    }
  }, [isSecure, isSupported, selectedDeviceId, refreshDevices]);

  useEffect(() => {
    checkPermission();

    return () => {
      if (permissionStatusRef.current) {
        permissionStatusRef.current.onchange = null;
      }
    };
  }, [checkPermission]);

  return {
    status,
    isSecure,
    isSupported,
    errorInfo,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    checkPermission,
    requestPermission,
    refreshDevices,
  };
}
