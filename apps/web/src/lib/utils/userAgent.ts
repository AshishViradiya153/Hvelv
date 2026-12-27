import { UAParser } from "ua-parser-js";

import { createCachedFunction } from "@/lib/utils/misc/cache";

const _isBot = (input: string | undefined): boolean => {
  if (!input) return false;
  return /bot|chatgpt|Googlebot|Mediapartners-Google|AdsBot-Google|googleweblight|Storebot-Google|Google-PageRenderer|Bingbot|BingPreview|Slurp|DuckDuckBot|baiduspider|yandex|sogou|LinkedInBot|bitlybot|tumblr|vkShare|quora link preview|facebookexternalhit|facebookcatalog|Twitterbot|applebot|redditbot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|ia_archiver/i.test(
    input,
  );
};

const isBotCached = createCachedFunction(_isBot, { maxSize: 1000 });

export function isBotUserAgent(input: string | null | undefined): boolean {
  if (!input) return false;
  return isBotCached(input);
}

const _userAgentFromString = (input: string | undefined): UserAgent => {
  return {
    ...new UAParser(input).getResult(),
    isBot: input === undefined ? false : isBotCached(input),
  };
};

export const userAgentFromString = createCachedFunction(_userAgentFromString, {
  maxSize: 1000,
});

export interface UserAgent {
  isBot: boolean;
  ua: string;
  browser: {
    name?: string | undefined;
    version?: string | undefined;
  };
  device: {
    model?: string | undefined;
    type?: string | undefined;
    vendor?: string | undefined;
  };
  engine: {
    name?: string | undefined;
    version?: string | undefined;
  };
  os: {
    name?: string | undefined;
    version?: string | undefined;
  };
  cpu: {
    architecture?: string | undefined;
  };
}
