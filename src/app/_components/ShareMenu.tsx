"use client";

import { FileDown, Link2, Save, Share2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { downloadBlob } from "~/lib/download";
import {
  ANALYSIS_EXTENSION,
  analysisLink,
  packAnalysis,
  type SharedAnalysis,
} from "~/lib/share";
import { Popover } from "./ui/Popover";

interface ShareMenuProps {
  /** What is on screen now: the rows the filters keep, and the results. */
  getAnalysis: () => SharedAnalysis;
  onExportPDF: () => void;
  disabled: boolean;
}

export function ShareMenu({
  getAnalysis,
  onExportPDF,
  disabled,
}: ShareMenuProps) {
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.error("Sharing failed:", error);
      toast.error("Unable to share this analysis", {
        description: "Try to save it as a file, or as a PDF.",
      });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const analysis = getAnalysis();
    const name = analysis.fileName.replace(/\.(csv|xlsx|csvai)$/i, "");
    downloadBlob(await packAnalysis(analysis), name + ANALYSIS_EXTENSION);
    toast.success("Analysis saved", {
      description: "Drop the file on the home page to open it again.",
    });
  };

  const copyLink = async () => {
    const link = await analysisLink(
      await packAnalysis(getAnalysis()),
      window.location.href,
    );
    if (!link) {
      toast.info("Too large for a link", {
        description: "Save it as a file and send the file instead.",
        action: { label: "Save", onClick: () => void run(save) },
      });
      return;
    }
    // In the address too: a reload or a bookmark brings the analysis back
    window.history.replaceState(null, "", link);
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied", {
        description: "It is in the address bar too: bookmark it to come back.",
      });
    } catch {
      toast.info("Copy the address of this page", {
        description: "The browser blocked the clipboard; the link is there.",
      });
    }
  };

  return (
    <Popover
      label="Share"
      icon={<Share2 aria-hidden="true" />}
      className="w-72 max-sm:-right-24"
    >
      {(close) => (
        <>
          <Item
            icon={Link2}
            name="Copy a link"
            hint="Opens the data, the charts, the answers and the chat."
            disabled={disabled || busy}
            onClick={() => {
              close();
              void run(copyLink);
            }}
          />
          <Item
            icon={Save}
            name="Save as a file"
            hint="The same, for any size. Open it from the home page."
            disabled={disabled || busy}
            onClick={() => {
              close();
              void run(save);
            }}
          />
          <Item
            icon={FileDown}
            name="Export as PDF"
            title="Export full report as PDF"
            hint="A report to read or print."
            disabled={disabled || busy}
            onClick={() => {
              close();
              onExportPDF();
            }}
          />
          <p className="text-muted border-line mt-2 border-t px-2 pt-2 pb-1 text-[11px] leading-4 text-pretty">
            Nothing is uploaded: the link and the file hold the rows themselves.
            Whoever has one can read them. Your API key is never in it.
          </p>
        </>
      )}
    </Popover>
  );
}

function Item({
  icon: Icon,
  name,
  hint,
  ...props
}: {
  icon: LucideIcon;
  name: string;
  hint: string;
  title?: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="hover:bg-hover flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors disabled:opacity-45"
      {...props}
    >
      <Icon className="text-accent mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        <span className="text-ui block font-medium">{name}</span>
        <span className="text-muted block text-xs text-pretty">{hint}</span>
      </span>
    </button>
  );
}
