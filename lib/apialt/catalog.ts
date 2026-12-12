import { annotateCatalog } from "@/lib/tools/contract";

export type ApiAltCategory =
  | "linkedin"
  | "reddit"
  | "x"
  | "youtube"
  | "web"
  | "pinterest"
  | "facebook"
  | "google"
  | "misc";

export type ApiAltAccess = "read" | "write" | "pii" | "blocked" | "generation";

export type ApiAltParam = {
  name: string;
  type: string;
  required: boolean;
  description: string;
  example?: unknown;
  normalizer?: "linkedinProfile" | "linkedinCompany" | "url" | "date" | "limit";
  max?: number;
};

export type ApiAltMethod = {
  id: string;
  provider?: "apialt" | "apify";
  category: ApiAltCategory;
  description: string;
  params: ApiAltParam[];
  credits: number;
  costUsd: number;
  access: ApiAltAccess;
};

export const apiAltCatalog: ApiAltMethod[] = [
  {
    "id": "linkedin.profile",
    "category": "linkedin",
    "description": "Full public profile by vanity id or URL.",
    "params": [
      {
        "name": "profile_id",
        "type": "string",
        "required": true,
        "description": "Public ID or URL — e.g. williamhgates"
      }
    ],
    "credits": 16,
    "costUsd": 0.0064,
    "access": "read"
  },
  {
    "id": "linkedin.profile-main",
    "category": "linkedin",
    "description": "Lighter profile card — headline, location, current role.",
    "params": [
      {
        "name": "profile_id",
        "type": "string",
        "required": true,
        "description": "Public ID or URL — e.g. williamhgates"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.profile-email",
    "category": "linkedin",
    "description": "Profile plus email when available.",
    "params": [
      {
        "name": "profile_id",
        "type": "string",
        "required": true,
        "description": "Public ID or URL — e.g. williamhgates"
      }
    ],
    "credits": 50,
    "costUsd": 0.02,
    "access": "pii"
  },
  {
    "id": "linkedin.profile-search",
    "category": "linkedin",
    "description": "People matching a keyword.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. staff engineer"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.service-search",
    "category": "linkedin",
    "description": "Services marketplace listings.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. web design"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.profile-comments",
    "category": "linkedin",
    "description": "Recent comments authored by a person.",
    "params": [
      {
        "name": "profile_id",
        "type": "string",
        "required": true,
        "description": "Public ID or URL — e.g. williamhgates"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.profile-reactions",
    "category": "linkedin",
    "description": "Recent reactions by a person.",
    "params": [
      {
        "name": "profile_id",
        "type": "string",
        "required": true,
        "description": "Public ID or URL — e.g. williamhgates"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.company",
    "category": "linkedin",
    "description": "Company page by slug or URL.",
    "params": [
      {
        "name": "company_name",
        "type": "string",
        "required": true,
        "description": "Company — e.g. openai"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.company-search",
    "category": "linkedin",
    "description": "Companies matching a keyword.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. stripe"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.post-search",
    "category": "linkedin",
    "description": "Public posts matching a keyword.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. series b"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.profile-posts",
    "category": "linkedin",
    "description": "Posts published by a person.",
    "params": [
      {
        "name": "profile_id",
        "type": "string",
        "required": true,
        "description": "Public ID or URL — e.g. williamhgates"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.company-posts",
    "category": "linkedin",
    "description": "Posts on a company page.",
    "params": [
      {
        "name": "company",
        "type": "string",
        "required": true,
        "description": "Company slug or URL — e.g. openai"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.post",
    "category": "linkedin",
    "description": "A single post by URL or activity URN.",
    "params": [
      {
        "name": "url",
        "type": "string",
        "required": true,
        "description": "Post URL or URN — e.g. https://www.linkedin.com/posts/…"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.post-reactions",
    "category": "linkedin",
    "description": "Reactions on a post.",
    "params": [
      {
        "name": "url",
        "type": "string",
        "required": true,
        "description": "Post URL or URN — e.g. https://www.linkedin.com/posts/…"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.comment-reactions",
    "category": "linkedin",
    "description": "Reactions on a comment.",
    "params": [
      {
        "name": "comment_urn",
        "type": "string",
        "required": true,
        "description": "Comment URN — e.g. urn:li:comment:…"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.post-comments",
    "category": "linkedin",
    "description": "Comment thread on a post.",
    "params": [
      {
        "name": "url",
        "type": "string",
        "required": true,
        "description": "Post URL or URN — e.g. https://www.linkedin.com/posts/…"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.post-comment-replies",
    "category": "linkedin",
    "description": "Replies under a comment.",
    "params": [
      {
        "name": "url",
        "type": "string",
        "required": true,
        "description": "Post URL or URN — e.g. https://www.linkedin.com/posts/…"
      },
      {
        "name": "comment_urn",
        "type": "string",
        "required": true,
        "description": "Parent comment URN — e.g. urn:li:comment:…"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "linkedin.ad-search",
    "category": "linkedin",
    "description": "Ad Library search.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Advertiser or keyword — e.g. stripe"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 4,
    "costUsd": 0.0016,
    "access": "read"
  },
  {
    "id": "linkedin.ad",
    "category": "linkedin",
    "description": "A single Ad Library creative.",
    "params": [
      {
        "name": "ad_id",
        "type": "string",
        "required": true,
        "description": "Ad ID — e.g. 123456789"
      }
    ],
    "credits": 4,
    "costUsd": 0.0016,
    "access": "read"
  },
  {
    "id": "linkedin.job",
    "category": "linkedin",
    "description": "A single job posting.",
    "params": [
      {
        "name": "job_id",
        "type": "string",
        "required": true,
        "description": "Job ID or URL — e.g. 4123456789"
      }
    ],
    "credits": 3,
    "costUsd": 0.0012,
    "access": "read"
  },
  {
    "id": "linkedin.job-search",
    "category": "linkedin",
    "description": "Job listings by keyword and location.",
    "params": [
      {
        "name": "keywords",
        "type": "string",
        "required": true,
        "description": "Keywords — e.g. machine learning"
      },
      {
        "name": "location",
        "type": "string",
        "required": false,
        "description": "Location — e.g. Bengaluru"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 3,
    "costUsd": 0.0012,
    "access": "read"
  },
  {
    "id": "linkedin.group",
    "category": "linkedin",
    "description": "A LinkedIn group by id or URL.",
    "params": [
      {
        "name": "group_id",
        "type": "string",
        "required": true,
        "description": "Group ID or URL — e.g. 12345"
      }
    ],
    "credits": 5,
    "costUsd": 0.002,
    "access": "read"
  },
  {
    "id": "linkedin.group-search",
    "category": "linkedin",
    "description": "Groups matching a keyword.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. product management"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 5,
    "costUsd": 0.002,
    "access": "read"
  },
  {
    "id": "linkedin.geo-id-search",
    "category": "linkedin",
    "description": "Resolve a location string to a LinkedIn geo id.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Location — e.g. Austin, Texas"
      }
    ],
    "credits": 3,
    "costUsd": 0.0012,
    "access": "read"
  },
  {
    "id": "linkedin.search",
    "category": "linkedin",
    "description": "People, companies, jobs, posts, and groups in one query.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. staff engineer"
      },
      {
        "name": "category",
        "type": "enum",
        "required": false,
        "description": "Category (all, people, companies, jobs, posts, groups)"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "youtube.search",
    "category": "youtube",
    "description": "Search videos by keyword.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Query — e.g. fastapi tutorial"
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "Sort (relevance, date, views, rating)"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 8"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "youtube.video",
    "category": "youtube",
    "description": "Metadata and comments for a video URL or id.",
    "params": [
      {
        "name": "url",
        "type": "string",
        "required": false,
        "description": "URL or ID — e.g. https://www.youtube.com/watch?v=…"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Comments — e.g. 10"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "youtube.channel",
    "category": "youtube",
    "description": "Recent uploads for a channel id.",
    "params": [
      {
        "name": "channel_id",
        "type": "string",
        "required": true,
        "description": "Channel ID — e.g. UCxxxx"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "x.search",
    "category": "x",
    "description": "Search X. Tabs: top, latest, latest + top, people, media, lists. Filters: language, from, replying to, mentioning, conversation, dates, min likes, reposts, replies, links, photos, videos, quotes, verified, X Premium, skip replies, skip reposts, near, within, geocode, place.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Words to search. Put a phrase in quotes. OR matches either side. A minus excludes a word, for example agents -bot. You can also type from:, to:, since:, until:, lang:, filter:links, filter:images, filter:videos, filter:quote, filter:verified, min_faves:, near:, within:, geocode:, place:, conversation_id:. Leave empty when another filter is set."
      },
      {
        "name": "or_terms",
        "type": "string",
        "required": false,
        "description": "Extra words or phrases, separated by commas. Combined with Query using OR. bitcoin, ethereum with query agents becomes (agents OR bitcoin OR ethereum)."
      },
      {
        "name": "tab",
        "type": "enum",
        "required": false,
        "description": "top: most relevant posts. latest: newest posts. latest_top: runs top and latest and merges them, duplicates removed, slower because it is two searches. people: accounts instead of posts. media: posts with a photo or video. lists: X lists that match the query."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "How many posts or accounts to return. 1 to 100. Default 20, one page. Above 20 the same page is scrolled for more results."
      },
      {
        "name": "lang",
        "type": "enum",
        "required": false,
        "description": "Only posts in this language. Empty means any language. en English, es Spanish, pt Portuguese, ja Japanese, fr French, de German, it Italian, ar Arabic, hi Hindi, ko Korean, zh Chinese, ru Russian, tr Turkish, id Indonesian, nl Dutch, pl Polish, sv Swedish, th Thai, vi Vietnamese, uk Ukrainian, el Greek, he Hebrew, fa Persian, bn Bengali, ta Tamil, te Telugu, mr Marathi, ur Urdu, gu Gujarati, pa Punjabi, ml Malayalam, kn Kannada, or Odia, ne Nepali, si Sinhala, my Burmese, km Khmer, lo Lao, bo Tibetan, am Amharic, sw Swahili, ha Hausa, yo Yoruba, zu Zulu, af Afrikaans, cs Czech, da Danish, fi Finnish, no Norwegian, hu Hungarian, ro Romanian, bg Bulgarian, sr Serbian, hr Croatian, sk Slovak, sl Slovenian, lt Lithuanian, lv Latvian, et Estonian, is Icelandic, ga Irish, cy Welsh, eu Basque, ca Catalan, gl Galician, fil Filipino, ms Malay, tl Tagalog."
      },
      {
        "name": "from_user",
        "type": "string",
        "required": false,
        "description": "Only posts written by this handle. With or without @. Becomes from:handle."
      },
      {
        "name": "to_user",
        "type": "string",
        "required": false,
        "description": "Only replies sent to this handle. Becomes to:handle."
      },
      {
        "name": "mentioning",
        "type": "string",
        "required": false,
        "description": "Only posts that mention this handle. Becomes @handle."
      },
      {
        "name": "conversation_id",
        "type": "string",
        "required": false,
        "description": "Only replies in this conversation. A numeric id or a status URL. This searches replies. The thread endpoint walks parent posts instead."
      },
      {
        "name": "since",
        "type": "string",
        "required": false,
        "description": "Only posts on or after this date. Format YYYY-MM-DD. Becomes since:date."
      },
      {
        "name": "until",
        "type": "string",
        "required": false,
        "description": "Only posts before this date. Format YYYY-MM-DD. Becomes until:date."
      },
      {
        "name": "min_likes",
        "type": "number",
        "required": false,
        "description": "Only posts with at least this many likes. Becomes min_faves:N."
      },
      {
        "name": "min_retweets",
        "type": "number",
        "required": false,
        "description": "Only posts with at least this many reposts. Becomes min_retweets:N."
      },
      {
        "name": "min_replies",
        "type": "number",
        "required": false,
        "description": "Only posts with at least this many replies. Becomes min_replies:N."
      },
      {
        "name": "links",
        "type": "enum",
        "required": false,
        "description": "yes: only posts that contain a link (filter:links). no: do not filter on links."
      },
      {
        "name": "images",
        "type": "enum",
        "required": false,
        "description": "yes: only posts with a photo (filter:images). no: do not filter on photos. If photos and videos are both yes, a post must have both."
      },
      {
        "name": "videos",
        "type": "enum",
        "required": false,
        "description": "yes: only posts with a video (filter:videos). no: do not filter on video."
      },
      {
        "name": "quotes",
        "type": "enum",
        "required": false,
        "description": "yes: only quote posts (filter:quote). no: include original posts and quotes."
      },
      {
        "name": "verified",
        "type": "enum",
        "required": false,
        "description": "yes: only posts from legacy verified accounts (filter:verified). no: everyone. This is not the blue check."
      },
      {
        "name": "blue",
        "type": "enum",
        "required": false,
        "description": "yes: only posts from X Premium / Twitter Blue accounts (filter:blue_verified). no: everyone."
      },
      {
        "name": "exclude_replies",
        "type": "enum",
        "required": false,
        "description": "yes: drop replies (-filter:replies). no: include replies."
      },
      {
        "name": "exclude_retweets",
        "type": "enum",
        "required": false,
        "description": "yes: drop reposts (-filter:nativeretweets). no: include reposts."
      },
      {
        "name": "near",
        "type": "string",
        "required": false,
        "description": "Only posts geotagged near this place name. Example: San Francisco. Becomes near:\"San Francisco\". Pair it with Within."
      },
      {
        "name": "within",
        "type": "enum",
        "required": false,
        "description": "Radius around Near or Geocode. Requires one of those. 1mi, 5mi, 10mi, 15mi, 25mi, 50mi, 100mi, 1km, 5km, 10km, 25km, 50km, 100km."
      },
      {
        "name": "geocode",
        "type": "string",
        "required": false,
        "description": "Latitude, longitude, and radius. Example: 37.77,-122.41,10mi. Becomes geocode:37.77,-122.41,10mi."
      },
      {
        "name": "place",
        "type": "string",
        "required": false,
        "description": "Only posts tagged with this X place id. Becomes place:ID."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "x.profile",
    "category": "x",
    "description": "One X profile. tab: posts, replies, highlights, articles, media, likes, followers, following, verified_followers, followers_you_follow, subscriptions, affiliates.",
    "params": [
      {
        "name": "username",
        "type": "string",
        "required": true,
        "description": "jack or https://x.com/jack"
      },
      {
        "name": "tab",
        "type": "enum",
        "required": false,
        "description": "posts, replies, highlights, articles, media, likes, followers, following, verified_followers, followers_you_follow, subscriptions, affiliates."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 20. Default 20."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "x.thread",
    "category": "x",
    "description": "A public post and its parent replies. No login. id is a status id or URL. conversation full walks parents, none returns one post.",
    "params": [
      {
        "name": "id",
        "type": "string",
        "required": true,
        "description": "20 or https://x.com/jack/status/20"
      },
      {
        "name": "conversation",
        "type": "enum",
        "required": false,
        "description": "full walks parent replies. none returns only this post."
      },
      {
        "name": "depth",
        "type": "number",
        "required": false,
        "description": "0 to 20. Used when conversation is full."
      },
      {
        "name": "lang",
        "type": "enum",
        "required": false,
        "description": "en, es, ja, hi, fr, de, pt, ar."
      },
      {
        "name": "features",
        "type": "enum",
        "required": false,
        "description": "Default sends the public embed feature flags. off omits them."
      }
    ],
    "credits": 5,
    "costUsd": 0.002,
    "access": "read"
  },
  {
    "id": "x.list",
    "category": "x",
    "description": "An X list. The id is resolved with the public oEmbed call, then the list is read with a logged-in session.",
    "params": [
      {
        "name": "list",
        "type": "string",
        "required": true,
        "description": "1146654567674912769 or https://x.com/i/lists/1146654567674912769"
      },
      {
        "name": "tab",
        "type": "enum",
        "required": false,
        "description": "posts, members, or followers."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 20. Default 20."
      },
      {
        "name": "lang",
        "type": "enum",
        "required": false,
        "description": "Passed to the public oEmbed call."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "x.article",
    "category": "x",
    "description": "One X article, including the title, summary, and full text.",
    "params": [
      {
        "name": "article",
        "type": "string",
        "required": true,
        "description": "https://x.com/thedankoe/article/2023779299367809063 or the id"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "facebook.ads",
    "category": "facebook",
    "description": "Public running ads by country, keyword, or advertiser page.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Keyword — e.g. leads"
      },
      {
        "name": "country",
        "type": "string",
        "required": false,
        "description": "Country — e.g. ALL"
      },
      {
        "name": "pageId",
        "type": "string",
        "required": false,
        "description": "Advertiser page ID"
      },
      {
        "name": "activeStatus",
        "type": "string",
        "required": false,
        "description": "Status — e.g. active"
      },
      {
        "name": "mediaType",
        "type": "string",
        "required": false,
        "description": "Media — e.g. all"
      },
      {
        "name": "searchType",
        "type": "string",
        "required": false,
        "description": "Keyword match — e.g. keyword_unordered"
      },
      {
        "name": "sort",
        "type": "string",
        "required": false,
        "description": "Sort — e.g. impressions"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Limit — e.g. 20"
      },
      {
        "name": "cursor",
        "type": "string",
        "required": false,
        "description": "Cursor"
      }
    ],
    "credits": 25,
    "costUsd": 0.01,
    "access": "read"
  },
  {
    "id": "google.people",
    "category": "google",
    "description": "Exact email match against a Google account session.",
    "params": [
      {
        "name": "email",
        "type": "string",
        "required": false,
        "description": "Email — e.g. name@company.com"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "pii"
  },
  {
    "id": "google.account",
    "category": "google",
    "description": "Whether Google has an account for this email.",
    "params": [
      {
        "name": "email",
        "type": "string",
        "required": false,
        "description": "Email — e.g. name@company.com"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "pii"
  },
  {
    "id": "pinterest.autocomplete",
    "category": "pinterest",
    "description": "All suggested keywords for a seed.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Seed keyword — e.g. home office"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "pinterest.search",
    "category": "pinterest",
    "description": "Ranked pins for a keyword, with position, image, title, and description.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Keyword — e.g. home office"
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "Pins — e.g. 20"
      }
    ],
    "credits": 15,
    "costUsd": 0.006,
    "access": "read"
  },
  {
    "id": "misc.email-verify",
    "category": "misc",
    "description": "Verify one address. Returns status, sub-status, and mail host.",
    "params": [
      {
        "name": "email",
        "type": "string",
        "required": true,
        "description": "Email — e.g. ada@example.com"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "pii"
  },
  {
    "id": "misc.reddit-report",
    "category": "misc",
    "description": "Report a post or comment to Reddit admins. This does not wait for a moderator.",
    "params": [
      {
        "name": "thing_id",
        "type": "string",
        "required": true,
        "description": "Post or comment id — e.g. t3_ or t1_"
      },
      {
        "name": "site_reason",
        "type": "string",
        "required": true,
        "description": "Site reason — e.g. This is spam"
      },
      {
        "name": "count",
        "type": "number",
        "required": false,
        "description": "Reports — e.g. 1"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "write"
  },
  {
    "id": "misc.reddit-report-user",
    "category": "misc",
    "description": "Report a username to Reddit admins. The reason is one string, 100 characters max.",
    "params": [
      {
        "name": "user",
        "type": "string",
        "required": true,
        "description": "Username — e.g. without u/"
      },
      {
        "name": "reason",
        "type": "string",
        "required": true,
        "description": "Reason — e.g. This is spam"
      },
      {
        "name": "count",
        "type": "number",
        "required": false,
        "description": "Reports — e.g. 1"
      },
      {
        "name": "details",
        "type": "string",
        "required": false,
        "description": "Details — e.g. optional JSON string"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "write"
  },
  {
    "id": "misc.reddit-vote",
    "category": "misc",
    "description": "Upvote, downvote, or clear a vote. dir 1 is up, -1 is down, 0 clears it. The response includes likes from that same account.",
    "params": [
      {
        "name": "id",
        "type": "string",
        "required": true,
        "description": "Post or comment id — e.g. t3_ or t1_"
      },
      {
        "name": "dir",
        "type": "number",
        "required": true,
        "description": "Direction — e.g. 1"
      },
      {
        "name": "count",
        "type": "number",
        "required": false,
        "description": "Votes — e.g. 1"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "write"
  },
  {
    "id": "misc.reddit-submit",
    "category": "misc",
    "description": "Create a post. kind is self, link, image, video, or videogif. text for a text post, url for anything else.",
    "params": [
      {
        "name": "sr",
        "type": "string",
        "required": true,
        "description": "Subreddit — e.g. test"
      },
      {
        "name": "title",
        "type": "string",
        "required": true,
        "description": "Title — e.g. Hello"
      },
      {
        "name": "kind",
        "type": "string",
        "required": false,
        "description": "Kind — e.g. self"
      },
      {
        "name": "text",
        "type": "string",
        "required": false,
        "description": "Text — e.g. body for a self post"
      },
      {
        "name": "url",
        "type": "string",
        "required": false,
        "description": "URL — e.g. https://example.com"
      },
      {
        "name": "nsfw",
        "type": "string",
        "required": false,
        "description": "NSFW — e.g. false"
      },
      {
        "name": "spoiler",
        "type": "string",
        "required": false,
        "description": "Spoiler — e.g. false"
      },
      {
        "name": "flair_id",
        "type": "string",
        "required": false,
        "description": "Flair id"
      },
      {
        "name": "flair_text",
        "type": "string",
        "required": false,
        "description": "Flair text"
      },
      {
        "name": "count",
        "type": "number",
        "required": false,
        "description": "Posts — e.g. 1"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "write"
  },
  {
    "id": "misc.reddit-comment",
    "category": "misc",
    "description": "Comment on a post or reply to a comment. thing_id is t3_ or t1_.",
    "params": [
      {
        "name": "thing_id",
        "type": "string",
        "required": true,
        "description": "Parent id — e.g. t3_ or t1_"
      },
      {
        "name": "text",
        "type": "string",
        "required": true,
        "description": "Text — e.g. comment"
      },
      {
        "name": "sr",
        "type": "string",
        "required": false,
        "description": "Subreddit — e.g. SupplementZero"
      },
      {
        "name": "count",
        "type": "number",
        "required": false,
        "description": "Comments — e.g. 1"
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "write"
  },
  {
    "id": "misc.reddit-subscribe",
    "category": "misc",
    "description": "Subscribe or leave a subreddit. Post and comment also subscribe first when the account is allowed.",
    "params": [
      {
        "name": "sr",
        "type": "string",
        "required": true,
        "description": "Subreddit — e.g. SupplementZero"
      },
      {
        "name": "action",
        "type": "string",
        "required": false,
        "description": "Action — e.g. sub"
      },
      {
        "name": "count",
        "type": "number",
        "required": false,
        "description": "Accounts — e.g. 1"
      }
    ],
    "credits": 5,
    "costUsd": 0.002,
    "access": "write"
  },
  {
    "id": "misc.captcha",
    "category": "misc",
    "description": "Pick a type. The form shows that type's fields. Image and grid come back as text. Everything else comes back as a token.",
    "params": [
      {
        "name": "type",
        "type": "enum",
        "required": false,
        "description": "Type (recaptcha-v3, recaptcha-v3-enterprise, recaptcha-v2, recaptcha-v2-invisible, recaptcha-v2-enterprise, turnstile, cloudflare-challenge, geetest-v3, geetest-v4, image, grid, bls, captchafox, friendly, lemin, hcaptcha, hcaptcha-enterprise)"
      },
      {
        "name": "page_url",
        "type": "string",
        "required": true,
        "description": "For: recaptcha-v3,recaptcha-v3-enterprise,recaptcha-v2,recaptcha-v2-invisible,recaptcha-v2-enterprise,turnstile,cloudflare-challenge,geetest-v3,geetest-v4,captchafox,friendly,lemin,hcaptcha,hcaptcha-enterprise. Page URL — e.g. https://example.com/form"
      },
      {
        "name": "site_key",
        "type": "string",
        "required": true,
        "description": "For: recaptcha-v3,recaptcha-v3-enterprise,recaptcha-v2,recaptcha-v2-invisible,recaptcha-v2-enterprise,turnstile,captchafox,friendly,hcaptcha,hcaptcha-enterprise. Site key — e.g. site key"
      },
      {
        "name": "action",
        "type": "string",
        "required": false,
        "description": "For: recaptcha-v3,recaptcha-v3-enterprise,turnstile. Action — e.g. verify"
      },
      {
        "name": "mode",
        "type": "enum",
        "required": false,
        "description": "For: recaptcha-v3,recaptcha-v3-enterprise,recaptcha-v2,recaptcha-v2-invisible,recaptcha-v2-enterprise. Mode (fast, browser)"
      },
      {
        "name": "image",
        "type": "string",
        "required": true,
        "description": "For: image,grid,bls. Image — e.g. https://… or base64"
      },
      {
        "name": "comment",
        "type": "string",
        "required": false,
        "description": "For: grid,bls. Question — e.g. select all the buses"
      },
      {
        "name": "rows",
        "type": "number",
        "required": false,
        "description": "For: grid. Rows — e.g. 3"
      },
      {
        "name": "cols",
        "type": "number",
        "required": false,
        "description": "For: grid. Columns — e.g. 3"
      },
      {
        "name": "numeric",
        "type": "enum",
        "required": false,
        "description": "For: image. Characters (1, 2)"
      },
      {
        "name": "case_sensitive",
        "type": "enum",
        "required": false,
        "description": "For: image. Case (1)"
      },
      {
        "name": "gt",
        "type": "string",
        "required": true,
        "description": "For: geetest-v3,geetest-v4. gt / captcha id — e.g. gt value"
      },
      {
        "name": "challenge",
        "type": "string",
        "required": true,
        "description": "For: geetest-v3. Challenge — e.g. challenge value"
      },
      {
        "name": "api_server",
        "type": "string",
        "required": false,
        "description": "For: geetest-v3. API server"
      },
      {
        "name": "captcha_id",
        "type": "string",
        "required": true,
        "description": "For: lemin. Captcha id — e.g. captcha id"
      },
      {
        "name": "div_id",
        "type": "string",
        "required": false,
        "description": "For: lemin. Div id"
      },
      {
        "name": "rqdata",
        "type": "string",
        "required": false,
        "description": "For: hcaptcha,hcaptcha-enterprise. rqdata — e.g. enterprise payload, if the page gives one"
      }
    ],
    "credits": 8,
    "costUsd": 0.0032,
    "access": "blocked"
  },
  {
    "id": "misc.image",
    "category": "misc",
    "description": "Generate or edit an image with Grok Imagine Image 2.0.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. a red cube on a white table"
      },
      {
        "name": "image",
        "type": "string",
        "required": false,
        "description": "Image URL — e.g. optional, edits this image"
      },
      {
        "name": "model",
        "type": "enum",
        "required": false,
        "description": "Model (grok-imagine-image-2.0, grok-imagine-image, grok-imagine-image-quality)"
      },
      {
        "name": "aspect_ratio",
        "type": "enum",
        "required": false,
        "description": "Aspect ratio (1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9, 5:2, auto)"
      },
      {
        "name": "resolution",
        "type": "enum",
        "required": false,
        "description": "Resolution (1k, 2k)"
      },
      {
        "name": "quality",
        "type": "enum",
        "required": false,
        "description": "Quality (low, medium, auto)"
      }
    ],
    "credits": 250,
    "costUsd": 0.1,
    "access": "generation"
  },
  {
    "id": "misc.video",
    "category": "misc",
    "description": "Text or image to video with Grok Imagine Video 1.5. Returns a video URL.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. a rocket lifting off at dusk"
      },
      {
        "name": "image",
        "type": "string",
        "required": false,
        "description": "Image URL — e.g. optional, animates this image"
      },
      {
        "name": "model",
        "type": "enum",
        "required": false,
        "description": "Model (grok-imagine-video-1.5, grok-imagine-video-1.5-lite, grok-imagine-video)"
      },
      {
        "name": "duration",
        "type": "number",
        "required": false,
        "description": "Seconds — e.g. 6"
      },
      {
        "name": "aspect_ratio",
        "type": "enum",
        "required": false,
        "description": "Aspect ratio (16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3, 21:9, 5:2)"
      },
      {
        "name": "resolution",
        "type": "enum",
        "required": false,
        "description": "Resolution (480p, 720p, 1080p)"
      }
    ],
    "credits": 2200,
    "costUsd": 0.88,
    "access": "generation"
  },
  {
    "id": "misc.video-status",
    "category": "misc",
    "description": "Poll a video that is still rendering.",
    "params": [
      {
        "name": "request_id",
        "type": "string",
        "required": true,
        "description": "Request id"
      }
    ],
    "credits": 0,
    "costUsd": 0,
    "access": "generation"
  },
  {
    "id": "misc.speech",
    "category": "misc",
    "description": "Text to speech. Returns MP3 audio as base64.",
    "params": [
      {
        "name": "text",
        "type": "string",
        "required": true,
        "description": "Text — e.g. Hello from ApiAlt."
      },
      {
        "name": "voice_id",
        "type": "string",
        "required": false,
        "description": "Voice — e.g. eve"
      },
      {
        "name": "language",
        "type": "string",
        "required": false,
        "description": "Language — e.g. en"
      },
      {
        "name": "speed",
        "type": "number",
        "required": false,
        "description": "Speed — e.g. 1"
      }
    ],
    "credits": 20,
    "costUsd": 0.008,
    "access": "generation"
  },
  {
    "id": "misc.midjourney",
    "category": "misc",
    "description": "Imagine a 4-image grid. Put Midjourney flags in the prompt, such as --v 8.2.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. a red apple on a white background --v 8.2"
      },
      {
        "name": "mode",
        "type": "enum",
        "required": false,
        "description": "Mode (relaxed, fast, turbo)"
      }
    ],
    "credits": 400,
    "costUsd": 0.16,
    "access": "generation"
  },
  {
    "id": "misc.midjourney-status",
    "category": "misc",
    "description": "Poll a Midjourney job that is still rendering.",
    "params": [
      {
        "name": "job_id",
        "type": "string",
        "required": true,
        "description": "Job id"
      }
    ],
    "credits": 0,
    "costUsd": 0,
    "access": "generation"
  },
  {
    "id": "misc.claude",
    "category": "misc",
    "description": "One prompt, one reply. Claude, GPT-6.2 Astra, Gemini 4, Grok 4.7, Grok 4.6, DeepSeek V4.1 Flash, and Jev 1.13. OpenAI-compatible at https://api.apialt.com/v1 with your ApiAlt key.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. What is 3+3?"
      },
      {
        "name": "model",
        "type": "enum",
        "required": false,
        "description": "Model (gpt-6.2-astra, gpt-6.2-astra-pro, gemini-4-hydrogen, gemini-4-neon, gemini-4-carbon, gemini-4-argon, claude-sonnet-5-5, claude-haiku-5-5, claude-opus-5-5, claude-fable-5-2, claude-sonnet-4-6, claude-opus-4-6, claude-haiku-4-5, deepseek-v4.1-flash, jev-1.13, grok-4.7, grok-4.6)"
      },
      {
        "name": "effort",
        "type": "enum",
        "required": false,
        "description": "Effort (low, medium, high, xhigh)"
      }
    ],
    "credits": 80,
    "costUsd": 0.032,
    "access": "generation"
  },
  {
    "id": "misc.antigravity",
    "category": "misc",
    "description": "Gemini 4 via the Antigravity CLI account. Separate from the Gemini website completion.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. Reply with the single word pong."
      },
      {
        "name": "model",
        "type": "string",
        "required": false,
        "description": "Model — e.g. gemini-4-neon"
      },
      {
        "name": "effort",
        "type": "string",
        "required": false,
        "description": "Effort — e.g. xhigh"
      }
    ],
    "credits": 80,
    "costUsd": 0.032,
    "access": "generation"
  },
  {
    "id": "misc.chatgpt-completions",
    "category": "misc",
    "description": "One prompt, one reply, from the ChatGPT website account. Separate from the Astra gateway.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. What is 3+3?"
      },
      {
        "name": "model",
        "type": "string",
        "required": false,
        "description": "Model — e.g. gpt-6.2-astra-wm"
      }
    ],
    "credits": 80,
    "costUsd": 0.032,
    "access": "generation"
  },
  {
    "id": "misc.chatgpt-chat",
    "category": "misc",
    "description": "Chat with the ChatGPT website account. Send a prompt, or a messages array from the API.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. What is 3+3?"
      },
      {
        "name": "model",
        "type": "string",
        "required": false,
        "description": "Model — e.g. gpt-6.2-astra-wm"
      }
    ],
    "credits": 80,
    "costUsd": 0.032,
    "access": "generation"
  },
  {
    "id": "misc.chatgpt-image",
    "category": "misc",
    "description": "Generate an image with the ChatGPT website account. Returns a PNG as base64.",
    "params": [
      {
        "name": "prompt",
        "type": "string",
        "required": true,
        "description": "Prompt — e.g. a red circle on white"
      },
      {
        "name": "image",
        "type": "string",
        "required": false,
        "description": "Reference — e.g. optional URL or base64, edits this image"
      },
      {
        "name": "model",
        "type": "enum",
        "required": false,
        "description": "Model (gpt-6-instant, gpt-image-2.6-sunburst)"
      },
      {
        "name": "size",
        "type": "enum",
        "required": false,
        "description": "Size (auto, 1024x1024, 1536x1024, 1024x1536)"
      },
      {
        "name": "quality",
        "type": "enum",
        "required": false,
        "description": "Quality (auto, low, medium, high)"
      },
      {
        "name": "n",
        "type": "enum",
        "required": false,
        "description": "Count (1, 2, 3, 4)"
      },
      {
        "name": "background",
        "type": "enum",
        "required": false,
        "description": "Background (auto, opaque, transparent)"
      },
      {
        "name": "output_format",
        "type": "enum",
        "required": false,
        "description": "Format (png, jpeg, webp)"
      }
    ],
    "credits": 250,
    "costUsd": 0.1,
    "access": "generation"
  },
  {
    "id": "reddit.search",
    "category": "reddit",
    "description": "Search posts. sort: new, hot, top, comments, relevance. t: hour, day, week, month, year, all. In q: quotes for a phrase, AND, OR, NOT, subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. The same filters are fields.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Words, a phrase in quotes, AND, OR, NOT. Operators: subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. Or use the fields below."
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "new (default), hot, top, comments, relevance."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      },
      {
        "name": "t",
        "type": "enum",
        "required": false,
        "description": "hour, day, week, month, year, all. Empty means no time filter."
      },
      {
        "name": "author",
        "type": "string",
        "required": false,
        "description": "Author — e.g. author:username"
      },
      {
        "name": "domain",
        "type": "string",
        "required": false,
        "description": "Domain — e.g. site:example.com"
      },
      {
        "name": "flair",
        "type": "string",
        "required": false,
        "description": "Flair — e.g. flair:Discussion"
      },
      {
        "name": "subreddit",
        "type": "string",
        "required": false,
        "description": "Subreddit — e.g. subreddit:SaaS"
      },
      {
        "name": "title",
        "type": "string",
        "required": false,
        "description": "Title contains — e.g. title:automation"
      },
      {
        "name": "body",
        "type": "string",
        "required": false,
        "description": "Body contains — e.g. selftext:automation"
      },
      {
        "name": "url",
        "type": "string",
        "required": false,
        "description": "URL contains — e.g. url:example.com"
      },
      {
        "name": "post_type",
        "type": "enum",
        "required": false,
        "description": "text is self:true. link is self:false. Empty means both."
      },
      {
        "name": "nsfw",
        "type": "enum",
        "required": false,
        "description": "no hides NSFW. yes only NSFW. Empty means no NSFW filter."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "reddit.feed",
    "category": "reddit",
    "description": "Front page, r/all, and r/popular. No keyword. Best, hot, new, top, rising, or controversial.",
    "params": [
      {
        "name": "feed",
        "type": "enum",
        "required": false,
        "description": "hot (default), best, new, top, rising, controversial."
      },
      {
        "name": "source",
        "type": "enum",
        "required": false,
        "description": "home (default), all, popular."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      },
      {
        "name": "t",
        "type": "enum",
        "required": false,
        "description": "hour, day, week, month, year, all. Empty means no time filter."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "reddit.subreddit-search",
    "category": "reddit",
    "description": "Search inside one subreddit. sort: relevance, hot, new, top, comments. In q: quotes, AND, OR, NOT, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. The same filters are fields.",
    "params": [
      {
        "name": "subreddit",
        "type": "string",
        "required": true,
        "description": "One name, with or without r/."
      },
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Words, a phrase in quotes, AND, OR, NOT. Operators: subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. Or use the fields below."
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "relevance (default), hot, new, top, comments."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      },
      {
        "name": "t",
        "type": "enum",
        "required": false,
        "description": "hour, day, week, month, year, all. Empty means no time filter."
      },
      {
        "name": "author",
        "type": "string",
        "required": false,
        "description": "Author — e.g. author:username"
      },
      {
        "name": "domain",
        "type": "string",
        "required": false,
        "description": "Domain — e.g. site:example.com"
      },
      {
        "name": "flair",
        "type": "string",
        "required": false,
        "description": "Flair — e.g. flair:Discussion"
      },
      {
        "name": "title",
        "type": "string",
        "required": false,
        "description": "Title contains — e.g. title:automation"
      },
      {
        "name": "body",
        "type": "string",
        "required": false,
        "description": "Body contains — e.g. selftext:automation"
      },
      {
        "name": "url",
        "type": "string",
        "required": false,
        "description": "URL contains — e.g. url:example.com"
      },
      {
        "name": "post_type",
        "type": "enum",
        "required": false,
        "description": "text is self:true. link is self:false. Empty means both."
      },
      {
        "name": "nsfw",
        "type": "enum",
        "required": false,
        "description": "no hides NSFW. yes only NSFW. Empty means no NSFW filter."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "reddit.subreddit-feed",
    "category": "reddit",
    "description": "One subreddit or several joined with +. feed: default, hot, new, top, rising, controversial, comments, sticky. A query searches them. In q: quotes, AND, OR, NOT, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no.",
    "params": [
      {
        "name": "subreddit",
        "type": "string",
        "required": true,
        "description": "One name, or several joined with +."
      },
      {
        "name": "feed",
        "type": "enum",
        "required": false,
        "description": "hot (default), default, new, top, rising, controversial, comments, sticky."
      },
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Words, a phrase in quotes, AND, OR, NOT. Operators: subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. Or use the fields below."
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "Used when a query is set. relevance (default), hot, new, top, comments."
      },
      {
        "name": "author",
        "type": "string",
        "required": false,
        "description": "Author — e.g. author:username"
      },
      {
        "name": "domain",
        "type": "string",
        "required": false,
        "description": "Domain — e.g. site:example.com"
      },
      {
        "name": "flair",
        "type": "string",
        "required": false,
        "description": "Flair — e.g. flair:Discussion"
      },
      {
        "name": "title",
        "type": "string",
        "required": false,
        "description": "Title contains — e.g. title:automation"
      },
      {
        "name": "body",
        "type": "string",
        "required": false,
        "description": "Body contains — e.g. selftext:automation"
      },
      {
        "name": "url",
        "type": "string",
        "required": false,
        "description": "URL contains — e.g. url:example.com"
      },
      {
        "name": "post_type",
        "type": "enum",
        "required": false,
        "description": "text is self:true. link is self:false. Empty means both."
      },
      {
        "name": "nsfw",
        "type": "enum",
        "required": false,
        "description": "no hides NSFW. yes only NSFW. Empty means no NSFW filter."
      },
      {
        "name": "t",
        "type": "enum",
        "required": false,
        "description": "hour, day, week, month, year, all. Empty means no time filter."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      },
      {
        "name": "num",
        "type": "enum",
        "required": false,
        "description": "1 or 2. Which stickied post. Default 1."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "reddit.post",
    "category": "reddit",
    "description": "One post and its comments, a sort, a single thread, more replies, duplicates, several ids, or posts linking to a URL.",
    "params": [
      {
        "name": "id",
        "type": "string",
        "required": false,
        "description": "One post id, one comment id, or several comma-separated."
      },
      {
        "name": "subreddit",
        "type": "string",
        "required": false,
        "description": "Subreddit — e.g. python"
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "confidence (best), top, new, old, controversial, qa, suggested. Empty uses Reddit's default."
      },
      {
        "name": "depth",
        "type": "enum",
        "required": false,
        "description": "0 to 10 nested replies. Empty uses Reddit's default."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      },
      {
        "name": "comment",
        "type": "string",
        "required": false,
        "description": "Focus one comment thread."
      },
      {
        "name": "context",
        "type": "enum",
        "required": false,
        "description": "0 to 8 parent comments around the focused comment."
      },
      {
        "name": "children",
        "type": "string",
        "required": false,
        "description": "Collapsed reply ids from a more object. Needs the post id."
      },
      {
        "name": "url",
        "type": "string",
        "required": false,
        "description": "Posts that link to this URL."
      },
      {
        "name": "metadata",
        "type": "enum",
        "required": false,
        "description": "1 returns the post or comment without the thread."
      },
      {
        "name": "duplicates",
        "type": "enum",
        "required": false,
        "description": "1 returns crossposts of the post."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "reddit.community",
    "category": "reddit",
    "description": "Find subreddits, or read one: about, rules, moderators, flair, wiki, and the rest. Search sort is relevance or activity.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Keyword for search, names, metadata, or autocomplete."
      },
      {
        "name": "view",
        "type": "enum",
        "required": false,
        "description": "search, names, metadata, popular, new, default, recommend, autocomplete, autocomplete_v2, about, rules, moderators, sidebar, traffic, post_flair, user_flair, requirements, submit, wiki, pages, revisions, discussions, stylesheet, emojis. Empty picks search when q is set, otherwise about."
      },
      {
        "name": "subreddit",
        "type": "string",
        "required": false,
        "description": "One name. recommend accepts several joined with +."
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "relevance (default) or activity. Community search only."
      },
      {
        "name": "page",
        "type": "string",
        "required": false,
        "description": "Wiki page name. Default index. discussions requires a page."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "reddit.user",
    "category": "reddit",
    "description": "Find users, or read one profile: about, posts, comments, overview, custom feeds, and username availability.",
    "params": [
      {
        "name": "username",
        "type": "string",
        "required": false,
        "description": "With or without u/."
      },
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "User search keyword."
      },
      {
        "name": "view",
        "type": "enum",
        "required": false,
        "description": "search, popular, new, about, available, trophies, ids, multis, overview, submitted, comments. Empty picks search when q is set, ids when ids is set, otherwise about."
      },
      {
        "name": "sort",
        "type": "enum",
        "required": false,
        "description": "new (default), hot, top, controversial. Used by overview, submitted, and comments."
      },
      {
        "name": "t",
        "type": "enum",
        "required": false,
        "description": "hour, day, week, month, year, all. Empty means no time filter."
      },
      {
        "name": "ids",
        "type": "string",
        "required": false,
        "description": "Account ids, comma-separated. t2_ is optional."
      },
      {
        "name": "limit",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 25."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.search",
    "category": "web",
    "description": "One normal Google results page. Same parameters as a web search: query, location, language, device, date, and advanced filters.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": true,
        "description": "Operators work: site:, intitle:, inurl:, filetype:, OR, and a minus to exclude."
      },
      {
        "name": "location",
        "type": "string",
        "required": false,
        "description": "City-level origin. Not with uule or lat/lon."
      },
      {
        "name": "uule",
        "type": "string",
        "required": false,
        "description": "Google uule. Not with location or lat/lon."
      },
      {
        "name": "lat",
        "type": "string",
        "required": true,
        "description": "Required with lon."
      },
      {
        "name": "lon",
        "type": "string",
        "required": true,
        "description": "Required with lat."
      },
      {
        "name": "radius",
        "type": "number",
        "required": false,
        "description": "Desktop 1-199. Mobile and tablet 1-1000."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country. The API also accepts any other ISO code."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "google_domain",
        "type": "string",
        "required": false,
        "description": "google.com, google.co.in, google.co.uk, google.fr, google.de."
      },
      {
        "name": "device",
        "type": "enum",
        "required": false,
        "description": "desktop is the default."
      },
      {
        "name": "num",
        "type": "number",
        "required": false,
        "description": "1 to 100. Default 10."
      },
      {
        "name": "start",
        "type": "number",
        "required": false,
        "description": "0, 10, 20."
      },
      {
        "name": "tbs",
        "type": "string",
        "required": false,
        "description": "qdr:h hour, qdr:d day, qdr:w week, qdr:m month, qdr:y year. Other tbs values work too."
      },
      {
        "name": "safe",
        "type": "enum",
        "required": false,
        "description": "active hides adult results."
      },
      {
        "name": "nfpr",
        "type": "enum",
        "required": false,
        "description": "1 drops results from the auto-corrected spelling."
      },
      {
        "name": "filter",
        "type": "enum",
        "required": false,
        "description": "Google's similar-results filter."
      },
      {
        "name": "tbm",
        "type": "enum",
        "required": false,
        "description": "Empty is normal web search."
      },
      {
        "name": "udm",
        "type": "string",
        "required": false,
        "description": "14 is the web tab. Leave empty for the normal page."
      },
      {
        "name": "lr",
        "type": "string",
        "required": false,
        "description": "lang_en or lang_en|lang_hi."
      },
      {
        "name": "cr",
        "type": "string",
        "required": false,
        "description": "countryUS or countryUS|countryIN."
      },
      {
        "name": "as_epq",
        "type": "string",
        "required": false,
        "description": "Results must contain this phrase."
      },
      {
        "name": "as_oq",
        "type": "string",
        "required": false,
        "description": "OR words."
      },
      {
        "name": "as_eq",
        "type": "string",
        "required": false,
        "description": "None of these words."
      },
      {
        "name": "as_q",
        "type": "string",
        "required": false,
        "description": "Added to the query."
      },
      {
        "name": "as_sitesearch",
        "type": "string",
        "required": false,
        "description": "Limit to one site."
      },
      {
        "name": "as_lq",
        "type": "string",
        "required": false,
        "description": "Pages that link to this URL."
      },
      {
        "name": "as_qdr",
        "type": "enum",
        "required": false,
        "description": "Advanced date window."
      },
      {
        "name": "as_nlo",
        "type": "string",
        "required": false,
        "description": "Low end of a number range."
      },
      {
        "name": "as_nhi",
        "type": "string",
        "required": false,
        "description": "High end of a number range."
      },
      {
        "name": "as_filetype",
        "type": "string",
        "required": false,
        "description": "pdf, doc, xls, ppt."
      },
      {
        "name": "as_occt",
        "type": "enum",
        "required": false,
        "description": "Where the words must appear."
      },
      {
        "name": "ludocid",
        "type": "string",
        "required": false,
        "description": "Google place id."
      },
      {
        "name": "kgmid",
        "type": "string",
        "required": false,
        "description": "Entity id."
      },
      {
        "name": "lsig",
        "type": "string",
        "required": false,
        "description": "Forces the map in the knowledge graph."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json is the parsed page. html adds the raw page."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Accepted. Every call already fetches a fresh page."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.news",
    "category": "web",
    "description": "Headlines from news.google.com. Search, or open a topic, publication, section, or story.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Optional when a topic, publication, section, story, or kgmid is set. site: and when: work."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "topic_token",
        "type": "string",
        "required": false,
        "description": "From menu_links or a /topics/ URL. Not with q."
      },
      {
        "name": "publication_token",
        "type": "string",
        "required": false,
        "description": "From a /publications/ URL. Not with q."
      },
      {
        "name": "section_token",
        "type": "string",
        "required": false,
        "description": "Sub-section. Can be used with a topic or publication token."
      },
      {
        "name": "story_token",
        "type": "string",
        "required": false,
        "description": "Full coverage of one story. Not with q."
      },
      {
        "name": "kgmid",
        "type": "string",
        "required": false,
        "description": "Must be used alone. Starts with /m/ or /g/."
      },
      {
        "name": "so",
        "type": "enum",
        "required": false,
        "description": "0 relevance, 1 date."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json is the parsed feed. html adds the raw feed."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the one-minute cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google News URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.images",
    "category": "web",
    "description": "Image results from Google. Original file, source page, and size.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Image search. site:, inurl:, and intitle: work."
      },
      {
        "name": "location",
        "type": "string",
        "required": false,
        "description": "City-level origin. Not with uule."
      },
      {
        "name": "uule",
        "type": "string",
        "required": false,
        "description": "Encoded location. Not with location."
      },
      {
        "name": "google_domain",
        "type": "string",
        "required": false,
        "description": "google.com, google.co.uk, google.co.in."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "cr",
        "type": "string",
        "required": false,
        "description": "countryUS or countryUS|countryCA."
      },
      {
        "name": "period_unit",
        "type": "enum",
        "required": false,
        "description": "Not with start_date or end_date."
      },
      {
        "name": "period_value",
        "type": "string",
        "required": false,
        "description": "How many period units. Default 1."
      },
      {
        "name": "start_date",
        "type": "string",
        "required": false,
        "description": "YYYYMMDD. Not with period."
      },
      {
        "name": "end_date",
        "type": "string",
        "required": false,
        "description": "YYYYMMDD. Not with period."
      },
      {
        "name": "chips",
        "type": "string",
        "required": false,
        "description": "From suggested_searches."
      },
      {
        "name": "tbs",
        "type": "string",
        "required": false,
        "description": "Raw filter. Wrapper params override the matching part."
      },
      {
        "name": "uds",
        "type": "string",
        "required": false,
        "description": "Filter token from a suggested search."
      },
      {
        "name": "imgar",
        "type": "enum",
        "required": false,
        "description": "Overrides tbs iar."
      },
      {
        "name": "imgsz",
        "type": "enum",
        "required": false,
        "description": "Large, medium, icon, or an exact size."
      },
      {
        "name": "image_color",
        "type": "enum",
        "required": false,
        "description": "Overrides tbs ic and isc."
      },
      {
        "name": "image_type",
        "type": "enum",
        "required": false,
        "description": "Overrides tbs itp."
      },
      {
        "name": "licenses",
        "type": "enum",
        "required": false,
        "description": "Overrides tbs sur."
      },
      {
        "name": "safe",
        "type": "enum",
        "required": false,
        "description": "active blurs explicit images."
      },
      {
        "name": "nfpr",
        "type": "enum",
        "required": false,
        "description": "1 excludes auto-corrected results."
      },
      {
        "name": "filter",
        "type": "enum",
        "required": false,
        "description": "1 hides very similar images."
      },
      {
        "name": "ijn",
        "type": "string",
        "required": false,
        "description": "0 to 99."
      },
      {
        "name": "device",
        "type": "enum",
        "required": false,
        "description": "desktop, tablet, or mobile."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json is parsed. html adds the raw page."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the short cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google Images URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.ai-mode",
    "category": "web",
    "description": "Answers from Google AI Mode, with citations.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Question or prompt."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "location",
        "type": "string",
        "required": false,
        "description": "City-level origin. Not with uule."
      },
      {
        "name": "uule",
        "type": "string",
        "required": false,
        "description": "Encoded location. Not with location."
      },
      {
        "name": "google_domain",
        "type": "string",
        "required": false,
        "description": "Google host."
      },
      {
        "name": "continuable",
        "type": "enum",
        "required": false,
        "description": "Return a token for a follow-up question."
      },
      {
        "name": "subsequent_request_token",
        "type": "string",
        "required": false,
        "description": "From a previous continuable response. Send a new query with it."
      },
      {
        "name": "image_url",
        "type": "string",
        "required": false,
        "description": "Optional image used as context."
      },
      {
        "name": "device",
        "type": "enum",
        "required": false,
        "description": "desktop, tablet, or mobile."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json, raw html, or markdown."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the short cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google AI Mode URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.ai-overview",
    "category": "web",
    "description": "AI Overview from the Google results page, with citations.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Question. Or send page_token from a web search instead."
      },
      {
        "name": "page_token",
        "type": "string",
        "required": false,
        "description": "ai_overview.page_token from web search. Use it immediately. Expires in about a minute."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country. uk is accepted as gb."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "location",
        "type": "string",
        "required": false,
        "description": "City-level origin. Not with uule."
      },
      {
        "name": "uule",
        "type": "string",
        "required": false,
        "description": "Encoded location. Not with location."
      },
      {
        "name": "google_domain",
        "type": "string",
        "required": false,
        "description": "Google host."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json, raw html, or markdown."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the short cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google AI Overview URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.ads",
    "category": "web",
    "description": "Search ads, shopping ads, and local service ads from Google.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "What you would type into Google."
      },
      {
        "name": "location",
        "type": "string",
        "required": true,
        "description": "Required unless uule is set. City-level origin."
      },
      {
        "name": "uule",
        "type": "string",
        "required": false,
        "description": "Encoded location. Not with location."
      },
      {
        "name": "ads_type",
        "type": "enum",
        "required": false,
        "description": "all, search ads, shopping ads, or local service ads."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country. uk is accepted as gb."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "google_domain",
        "type": "string",
        "required": false,
        "description": "Google host."
      },
      {
        "name": "safe",
        "type": "enum",
        "required": false,
        "description": "active blurs adult results. off does not."
      },
      {
        "name": "nfpr",
        "type": "enum",
        "required": false,
        "description": "1 drops Google's spelling correction."
      },
      {
        "name": "device",
        "type": "enum",
        "required": false,
        "description": "desktop, tablet, or mobile."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json, raw html, or markdown."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the short cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.ads-transparency",
    "category": "web",
    "description": "Ad creatives from the Google Ads Transparency Center by domain or advertiser id.",
    "params": [
      {
        "name": "text",
        "type": "string",
        "required": true,
        "description": "Domain, brand, or keyword. Required unless advertiser_id is set."
      },
      {
        "name": "advertiser_id",
        "type": "string",
        "required": false,
        "description": "AR id from an advertiser URL. Comma-separated for up to 10."
      },
      {
        "name": "region",
        "type": "string",
        "required": false,
        "description": "US, IN, GB, anywhere, or a numeric region such as 2840."
      },
      {
        "name": "platform",
        "type": "enum",
        "required": false,
        "description": "PLAY, MAPS, SEARCH, SHOPPING, or YOUTUBE."
      },
      {
        "name": "creative_format",
        "type": "enum",
        "required": false,
        "description": "text, image, or video."
      },
      {
        "name": "start_date",
        "type": "string",
        "required": false,
        "description": "YYYYMMDD. Ads shown on or after this day."
      },
      {
        "name": "end_date",
        "type": "string",
        "required": false,
        "description": "YYYYMMDD. Ads shown on or before this day."
      },
      {
        "name": "num",
        "type": "string",
        "required": false,
        "description": "1 to 100. Default 40."
      },
      {
        "name": "next_page_token",
        "type": "string",
        "required": false,
        "description": "Token from pagination.next_page_token."
      },
      {
        "name": "get_advertiser",
        "type": "enum",
        "required": false,
        "description": "Needs a single advertiser_id. Adds name and country."
      },
      {
        "name": "political_ads",
        "type": "enum",
        "required": false,
        "description": "Not supported yet. true returns 400."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json, raw response, or markdown."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the short cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Transparency Center URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  },
  {
    "id": "web.autocomplete",
    "category": "web",
    "description": "Google search suggestions for a partial query.",
    "params": [
      {
        "name": "q",
        "type": "string",
        "required": false,
        "description": "Partial query. Completions are generated for this text."
      },
      {
        "name": "gl",
        "type": "enum",
        "required": false,
        "description": "Two-letter country. uk is accepted as gb."
      },
      {
        "name": "hl",
        "type": "enum",
        "required": false,
        "description": "Interface language."
      },
      {
        "name": "client",
        "type": "enum",
        "required": false,
        "description": "Which Google autocomplete client to mimic."
      },
      {
        "name": "cp",
        "type": "string",
        "required": false,
        "description": "Cursor position from 0 to the length of q. Empty means the end of q."
      },
      {
        "name": "output",
        "type": "enum",
        "required": false,
        "description": "json, raw response, or markdown."
      },
      {
        "name": "json_restrictor",
        "type": "string",
        "required": false,
        "description": "Comma-separated top-level fields to keep."
      },
      {
        "name": "no_cache",
        "type": "enum",
        "required": false,
        "description": "Bypass the short cache."
      },
      {
        "name": "zero_trace",
        "type": "enum",
        "required": false,
        "description": "Drops the Google Autocomplete URL from the response."
      }
    ],
    "credits": 10,
    "costUsd": 0.004,
    "access": "read"
  }
];

apiAltCatalog.push(
  {
    id: "apify.linkedin-post-search",
    provider: "apify",
    category: "linkedin",
    description: "Search public LinkedIn posts. Returns posts with engagement counts. Does not scrape individual reactions or comments.",
    params: [
      { name: "searchQueries", type: "string[]", required: true, description: "Search queries." },
      { name: "maxPosts", type: "number", required: false, description: "Posts per query. Capped at 20." },
      { name: "postedLimit", type: "string", required: false, description: "Age limit, for example month." },
      { name: "sortBy", type: "string", required: false, description: "relevance or date." },
    ],
    credits: 0,
    costUsd: 0.002,
    access: "read",
  },
  {
    id: "apify.linkedin-profile-posts",
    provider: "apify",
    category: "linkedin",
    description: "Recent posts from a LinkedIn profile or company page URL. Does not scrape individual reactions or comments.",
    params: [
      { name: "targetUrls", type: "string[]", required: true, description: "Profile or company page URLs." },
      { name: "maxPosts", type: "number", required: false, description: "Posts per URL. Capped at 10." },
    ],
    credits: 0,
    costUsd: 0.002,
    access: "read",
  },
);

annotateCatalog(apiAltCatalog);

const byId = new Map(apiAltCatalog.map((method) => [method.id, method]));

export function apiAltMethod(id: string): ApiAltMethod | undefined {
  return byId.get(id);
}
