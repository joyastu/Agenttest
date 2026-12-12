"use client";

import { Children, isValidElement, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components, type UrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

type Kind = "image" | "video" | "audio" | "youtube" | "vimeo";

const IMAGE = /\.(?:apng|avif|gif|jpe?g|png|svg|webp)(?=$|[?#])/i;
const VIDEO = /\.(?:m4v|mov|mp4|ogv|webm)(?=$|[?#])/i;
const AUDIO = /\.(?:aac|flac|m4a|mp3|oga|ogg|wav)(?=$|[?#])/i;

function safeHttpUrl(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

function allowUrl(value: string): string {
  if (safeHttpUrl(value)) return value;
  if (/^mailto:[^\s@]+@[^\s@]+/i.test(value)) return value;
  return "";
}

const urlTransform: UrlTransform = (value) => allowUrl(value);

function kindOf(href: string): Kind | undefined {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return undefined;
  }
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname;
  if (host === "youtu.be" && path.length > 1) return "youtube";
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    if (url.searchParams.get("v") || /^\/(?:embed|live|shorts)\//.test(path)) return "youtube";
  }
  if ((host === "vimeo.com" || host === "player.vimeo.com") && /\/(?:video\/)?\d+/.test(path)) {
    return "vimeo";
  }
  const target = `${path}${url.search}`;
  if (IMAGE.test(target)) return "image";
  if (VIDEO.test(target)) return "video";
  if (AUDIO.test(target)) return "audio";
  return undefined;
}

function youtubeEmbed(href: string): string | undefined {
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, "");
  let id = "";
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? "";
  else if (url.searchParams.get("v")) id = url.searchParams.get("v") ?? "";
  else {
    const match = url.pathname.match(/^\/(?:embed|live|shorts)\/([^/?#]+)/);
    if (match) id = match[1];
  }
  if (!/^[\w-]{6,20}$/.test(id)) return undefined;
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

function vimeoEmbed(href: string): string | undefined {
  const match = new URL(href).pathname.match(/\/(?:video\/)?(\d+)/);
  if (!match) return undefined;
  return `https://player.vimeo.com/video/${match[1]}`;
}

function attr(tag: string, name: string): string | undefined {
  const match = tag.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, "i"),
  );
  const value = (match?.[1] ?? match?.[2] ?? match?.[3])?.trim();
  return value || undefined;
}

function replaceMediaTags(source: string): string {
  return source
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const src = safeHttpUrl(attr(tag, "src"));
      if (!src) return tag;
      const alt = (attr(tag, "alt") ?? "").replace(/[[\]\n]/g, "");
      return `\n\n![${alt}](${src})\n\n`;
    })
    .replace(/<(video|audio)\b[^>]*>[\s\S]*?<\/\1>/gi, (tag) => {
      const nested = tag.match(/<source\b[^>]*>/i);
      const src = safeHttpUrl(attr(tag, "src")) ?? (nested ? safeHttpUrl(attr(nested[0], "src")) : undefined);
      if (!src) return tag;
      return `\n\n${src}\n\n`;
    })
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, (tag) => {
      const src = safeHttpUrl(attr(tag, "src"));
      if (!src) return tag;
      return `\n\n${src}\n\n`;
    });
}

function prepare(text: string): string {
  return text
    .split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g)
    .map((part, index) => (index % 2 === 1 ? part : replaceMediaTags(part)))
    .join("");
}

function labelOf(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children) && children.length === 1) return labelOf(children[0]);
  return "";
}

function isBare(children: ReactNode, href: string): boolean {
  const label = labelOf(children).trim();
  return label === href || label === href.replace(/\/$/, "");
}

function ChatImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <a href={src} target="_blank" rel="noreferrer noopener">
        {alt || src}
      </a>
    );
  }
  return (
    // Remote hosts are not known ahead of time, so next/image cannot allow them.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="md-image"
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      ref={(node) => {
        if (node?.complete && node.naturalWidth === 0) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}

function ChatVideo({ src }: { src: string }) {
  return <video className="md-video" src={src} controls playsInline preload="metadata" />;
}

function ChatAudio({ src }: { src: string }) {
  return <audio className="md-audio" src={src} controls preload="metadata" />;
}

function Frame({ src, title }: { src: string; title: string }) {
  return (
    <span className="md-frame">
      <iframe
        src={src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </span>
  );
}

function renderHref(href: string, children: ReactNode, alt: string) {
  const kind = kindOf(href);
  if (kind === "image") return <ChatImage src={href} alt={alt} />;
  if (kind === "video") return <ChatVideo src={href} />;
  if (kind === "audio") return <ChatAudio src={href} />;
  if (!isBare(children, href)) return null;
  if (kind === "youtube") {
    const embed = youtubeEmbed(href);
    if (embed) return <Frame src={embed} title="YouTube video" />;
  }
  if (kind === "vimeo") {
    const embed = vimeoEmbed(href);
    if (embed) return <Frame src={embed} title="Vimeo video" />;
  }
  return null;
}

function isMediaElement(node: ReactNode): boolean {
  return (
    isValidElement(node) &&
    (node.type === ChatImage || node.type === ChatVideo || node.type === ChatAudio || node.type === Frame)
  );
}

function onlyMedia(children: ReactNode): boolean {
  const nodes = Children.toArray(children).filter((node) => !(typeof node === "string" && node.trim() === ""));
  return nodes.length > 0 && nodes.every(isMediaElement);
}

const components: Components = {
  a: ({ href, children }) => {
    const url = safeHttpUrl(href);
    if (url) {
      const media = renderHref(url, children, "");
      if (media) return media;
    }
    if (!href || allowUrl(href) === "") return <span>{children}</span>;
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => {
    const url = safeHttpUrl(typeof src === "string" ? src : undefined);
    if (!url) return null;
    const media = renderHref(url, alt ?? "", alt ?? "");
    return media ?? <ChatImage src={url} alt={alt ?? ""} />;
  },
  p: ({ children }) => (onlyMedia(children) ? <div className="md-block">{children}</div> : <p>{children}</p>),
  table: ({ children }) => (
    <div className="md-table">
      <table>{children}</table>
    </div>
  ),
  pre: ({ children }) => <pre className="md-pre">{children}</pre>,
};

export function ChatMarkdown({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
        urlTransform={urlTransform}
        disallowedElements={["script", "style", "iframe", "object", "embed"]}
      >
        {prepare(text)}
      </ReactMarkdown>
    </div>
  );
}
