import { useState, useRef, useCallback, useEffect } from "react";
import useCameraPermission from "./useCameraPermission";

export default function useCamera({ facingMode = "user" } = {}) {
  const [stream, setStream] = useState(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState(null);
  const [detailedError, setDetailedError] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const {
    status: permissionStatus,
    isSecure,
    isSupported,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    requestPermission,
    checkPermission,
    refreshDevices,
  } = useCameraPermission();

  const onTrackEnded = useCallback(() => {
    setError("Camera disconnected. Please reconnect and restart.");
    setDetailedError({
      type: "TrackEnded",
      message: "Camera disconnected or unplugged.",
      action: "Please reconnect your webcam and restart the scanner.",
    });
    setActive(false);
    streamRef.current = null;
    setStream(null);
  }, []);

  const start = useCallback(
    async (facing, targetDeviceId) => {
      try {
        setError(null);
        setDetailedError(null);

        if (!isSecure) {
          const msg = "Camera requires a secure HTTPS connection.";
          setError(msg);
          setDetailedError({
            type: "SecurityError",
            message: msg,
            action: "Access AttendEase via HTTPS or localhost.",
          });
          setActive(false);
          return false;
        }

        const mode = facing || facingMode;
        const devId = targetDeviceId || selectedDeviceId;
        let s;

        // Constraint hierarchy: Specific deviceId -> Ideal facingMode -> Fallback resolution -> Basic video
        try {
          const videoConstraints = devId
            ? { deviceId: { exact: devId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : {
                facingMode: mode ? { ideal: mode } : undefined,
                width: { ideal: 1280 },
                height: { ideal: 720 },
              };

          s = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        } catch {
          // Relax constraints if device/resolution was overconstrained
          try {
            s = await navigator.mediaDevices.getUserMedia({
              video: devId ? { deviceId: { exact: devId } } : { width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
          } catch {
            s = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          }
        }

        s.getTracks().forEach((t) => {
          t.addEventListener("ended", onTrackEnded);
        });

        streamRef.current = s;
        setStream(s);

        if (videoRef.current) {
          videoRef.current.srcObject = s;
          try {
            await videoRef.current.play();
          } catch (playErr) {
            if (playErr.name === "NotAllowedError") {
              const msg = "Camera autoplay blocked by browser. Tap video to resume.";
              setError(msg);
              setDetailedError({
                type: "NotAllowedError",
                message: msg,
                action: "Interact with the screen or enable media autoplay.",
              });
            } else {
              setError("Camera play failed: " + playErr.message);
            }
            s.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            setStream(null);
            return false;
          }
          setActive(true);
        } else {
          setActive(true);
        }

        refreshDevices();
        return true;
      } catch (err) {
        let parsed = {
          type: err.name || "UnknownError",
          message: err.message || "Camera access denied",
          action: "Please verify camera settings and retry.",
        };

        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          parsed = {
            type: "NotAllowedError",
            message: "Camera permission denied or blocked.",
            action: "Click the lock icon in the browser address bar to allow camera access.",
          };
        } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
          parsed = {
            type: "NotReadableError",
            message: "Camera is currently held by another application (Zoom, Meet, Teams).",
            action: "Close other video applications and retry.",
          };
        } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
          parsed = {
            type: "NotFoundError",
            message: "No webcam or video camera found.",
            action: "Attach an external camera or use a device with an integrated webcam.",
          };
        }

        setError(parsed.message);
        setDetailedError(parsed);
        setActive(false);
        return false;
      }
    },
    [facingMode, isSecure, selectedDeviceId, onTrackEnded, refreshDevices]
  );

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStream(null);
    setActive(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  return {
    videoRef,
    stream,
    active,
    error,
    detailedError,
    permissionStatus,
    isSecure,
    isSupported,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    requestPermission,
    checkPermission,
    start,
    stop,
  };
}
