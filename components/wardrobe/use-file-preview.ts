"use client";

import { useEffect, useRef, useState } from "react";
import { isPhoto, MAX_FORM_FILE_BYTES, preparePhoto, type PhotoUse } from "@/lib/ui/photo";

export type ImageSize = { width: number; height: number };

/**
 * Holds the file a form will send, a preview of it, and its size when it is a photo.
 * With a `photoUse`, a photo is made smaller first. Every other file is sent as it is.
 */
export function useFilePreview(photoUse?: PhotoUse) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [size, setSize] = useState<ImageSize | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  /** Drops the photo being prepared, when another is chosen or the form goes away. */
  const abandon = useRef<(() => void) | null>(null);

  /** Sends a form that was waiting for the photo, once its size fields are on the page. */
  const resume = useRef<(() => void) | null>(null);

  useEffect(() => () => abandon.current?.(), []);

  useEffect(() => {
    resume.current?.();
    resume.current = null;
  }, [file]);

  useEffect(() => {
    if (!file?.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [file]);

  const settle = (next: { file?: File; size?: ImageSize; problem?: string }) => {
    putInInput(inputRef.current, next.file ?? null);
    setFile(next.file ?? null);
    setSize(next.size ?? null);
    setProblem(next.problem ?? null);
    setIsPreparing(false);
  };

  const choose = async (chosen: File | null) => {
    abandon.current?.();
    abandon.current = null;
    if (!chosen) return settle({});

    if (!photoUse || !isPhoto(chosen)) {
      return chosen.size > MAX_FORM_FILE_BYTES
        ? settle({ problem: "That file is larger than 4MB. Choose a smaller one." })
        : settle({ file: chosen });
    }

    let isCurrent = true;
    const form = holdSubmit(inputRef.current?.form ?? null);
    abandon.current = () => {
      isCurrent = false;
      form.release();
    };
    setFile(null);
    setSize(null);
    setProblem(null);
    setIsPreparing(true);
    putInInput(inputRef.current, chosen);

    const prepared = await preparePhoto(chosen, photoUse);
    if (!isCurrent) return;
    if (prepared.status === "failed") {
      abandon.current?.();
      settle({ problem: prepared.message });
      return;
    }
    resume.current = form.releaseAndSubmit;
    settle({ file: prepared.file, size: { width: prepared.width, height: prepared.height } });
  };

  return { inputRef, file, previewUrl, size, problem, isPreparing, choose, clear: () => void choose(null) };
}

/** The form submits its input, so the input has to hold the file that should be sent. */
function putInInput(input: HTMLInputElement | null, file: File | null) {
  if (!input) return;
  if (!file) {
    input.value = "";
    return;
  }
  if (input.files?.[0] === file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
}

/** Keeps a press of the submit button until the photo is ready, so it never sends the original. */
function holdSubmit(form: HTMLFormElement | null) {
  let wasPressed = false;
  let submitter: HTMLElement | null = null;
  const hold = (event: SubmitEvent) => {
    event.preventDefault();
    event.stopPropagation();
    wasPressed = true;
    submitter = event.submitter;
  };
  const release = () => form?.removeEventListener("submit", hold);
  form?.addEventListener("submit", hold);
  return {
    release,
    releaseAndSubmit: () => {
      release();
      if (wasPressed && form?.isConnected) form.requestSubmit(submitter);
    }
  };
}
