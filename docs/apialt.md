API reference

One REST API. One key. JSON everywhere.
Pull structured data from LinkedIn, Reddit, YouTube, X, and Facebook from your own code. Every successful call is metered in credits. Failed calls are free.

Authentication
Send your API key in the X-API-Key header. Keys belong to your account and consume its credits. Create and rotate them in the dashboard. Keep keys on a server — never in a browser or mobile app.

X-API-Key: alt_…
Making a request
All catalog methods are called through a single endpoint. Pass the method id in api and its fields in params.

POST https://app.apialt.com/api/v1/run

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
    "api": "linkedin.profile-search",
    "params": { "q": "engineer", "limit": 10 }
  }'
Field	Type	Description
api	string, required	Catalog id, for example linkedin.profile-search
params	object	Fields for that method. See the catalog below.
A successful response always looks like this:

{
  "ok": true,
  "api": "linkedin.profile-search",
  "credits_charged": 5,
  "status": 200,
  "ms": 842,
  "data": { }
}
Errors & limits
Errors return JSON with ok: false and an error message. Credits are not charged.

Status	Meaning
400	Missing or invalid parameters
401	Missing or invalid API key
402	Out of credits
403	Method is not available on your plan
404	Unknown method id
429	Concurrency limit reached — retry with backoff
5xx	Temporary failure — retry with exponential backoff
Trial accounts run 5 requests at a time. Additional calls wait up to 20 seconds, then return 429.
Most list methods accept a limit of at most 25 results per call. Sales Navigator lead and account search return up to 2,500.
Do not retry 4xx responses unless you change the request. Retry 429 and 5xx with backoff.
LinkedIn API
People, companies, jobs, posts, ads, groups, Sales Navigator search, and outreach.

Profile
linkedin.profile
Full public profile by vanity id or URL.

16 credits · $0.0064

Parameter	Type	Description
profile_id	string, required	Public ID or URL — e.g. williamhgates
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile",
  "params": {
    "profile_id": "williamhgates"
  }
}'
Profile (main)
linkedin.profile-main
Lighter profile card — headline, location, current role.

10 credits · $0.004

Parameter	Type	Description
profile_id	string, required	Public ID or URL — e.g. williamhgates
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile-main",
  "params": {
    "profile_id": "williamhgates"
  }
}'
Profile + email
linkedin.profile-email
Profile plus email when available.

50 credits · $0.02

Parameter	Type	Description
profile_id	string, required	Public ID or URL — e.g. williamhgates
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile-email",
  "params": {
    "profile_id": "williamhgates"
  }
}'
Profile search
linkedin.profile-search
People matching a keyword.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Query — e.g. staff engineer
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile-search",
  "params": {
    "q": "staff engineer",
    "limit": 10
  }
}'
Service search
linkedin.service-search
Services marketplace listings.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Query — e.g. web design
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.service-search",
  "params": {
    "q": "web design",
    "limit": 10
  }
}'
Profile comments
linkedin.profile-comments
Recent comments authored by a person.

10 credits · $0.004

Parameter	Type	Description
profile_id	string, required	Public ID or URL — e.g. williamhgates
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile-comments",
  "params": {
    "profile_id": "williamhgates",
    "limit": 10
  }
}'
Profile reactions
linkedin.profile-reactions
Recent reactions by a person.

10 credits · $0.004

Parameter	Type	Description
profile_id	string, required	Public ID or URL — e.g. williamhgates
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile-reactions",
  "params": {
    "profile_id": "williamhgates",
    "limit": 10
  }
}'
Company
linkedin.company
Company page by slug or URL.

10 credits · $0.004

Parameter	Type	Description
company_name	string, required	Company — e.g. openai
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.company",
  "params": {
    "company_name": "openai"
  }
}'
Company search
linkedin.company-search
Companies matching a keyword.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Query — e.g. stripe
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.company-search",
  "params": {
    "q": "stripe",
    "limit": 10
  }
}'
Post search
linkedin.post-search
Public posts matching a keyword.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Query — e.g. series b
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.post-search",
  "params": {
    "q": "series b",
    "limit": 10
  }
}'
Profile posts
linkedin.profile-posts
Posts published by a person.

10 credits · $0.004

Parameter	Type	Description
profile_id	string, required	Public ID or URL — e.g. williamhgates
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.profile-posts",
  "params": {
    "profile_id": "williamhgates",
    "limit": 10
  }
}'
Company posts
linkedin.company-posts
Posts on a company page.

10 credits · $0.004

Parameter	Type	Description
company	string, required	Company slug or URL — e.g. openai
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.company-posts",
  "params": {
    "company": "openai",
    "limit": 10
  }
}'
Post
linkedin.post
A single post by URL or activity URN.

10 credits · $0.004

Parameter	Type	Description
url	string, required	Post URL or URN — e.g. https://www.linkedin.com/posts/…
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.post",
  "params": {
    "url": "https://www.linkedin.com/posts/…"
  }
}'
Post reactions
linkedin.post-reactions
Reactions on a post.

10 credits · $0.004

Parameter	Type	Description
url	string, required	Post URL or URN — e.g. https://www.linkedin.com/posts/…
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.post-reactions",
  "params": {
    "url": "https://www.linkedin.com/posts/…",
    "limit": 10
  }
}'
Comment reactions
linkedin.comment-reactions
Reactions on a comment.

10 credits · $0.004

Parameter	Type	Description
comment_urn	string, required	Comment URN — e.g. urn:li:comment:…
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.comment-reactions",
  "params": {
    "comment_urn": "urn:li:comment:…",
    "limit": 10
  }
}'
Post comments
linkedin.post-comments
Comment thread on a post.

10 credits · $0.004

Parameter	Type	Description
url	string, required	Post URL or URN — e.g. https://www.linkedin.com/posts/…
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.post-comments",
  "params": {
    "url": "https://www.linkedin.com/posts/…",
    "limit": 10
  }
}'
Comment replies
linkedin.post-comment-replies
Replies under a comment.

10 credits · $0.004

Parameter	Type	Description
url	string, required	Post URL or URN — e.g. https://www.linkedin.com/posts/…
comment_urn	string, required	Parent comment URN — e.g. urn:li:comment:…
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.post-comment-replies",
  "params": {
    "url": "https://www.linkedin.com/posts/…",
    "comment_urn": "urn:li:comment:…",
    "limit": 10
  }
}'
Ad search
linkedin.ad-search
Ad Library search.

4 credits · $0.0016

Parameter	Type	Description
q	string, required	Advertiser or keyword — e.g. stripe
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.ad-search",
  "params": {
    "q": "stripe",
    "limit": 10
  }
}'
Ad
linkedin.ad
A single Ad Library creative.

4 credits · $0.0016

Parameter	Type	Description
ad_id	string, required	Ad ID — e.g. 123456789
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.ad",
  "params": {
    "ad_id": "123456789"
  }
}'
Job
linkedin.job
A single job posting.

3 credits · $0.0012

Parameter	Type	Description
job_id	string, required	Job ID or URL — e.g. 4123456789
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.job",
  "params": {
    "job_id": "4123456789"
  }
}'
Job search
linkedin.job-search
Job listings by keyword and location.

3 credits · $0.0012

Parameter	Type	Description
keywords	string, required	Keywords — e.g. machine learning
location	string	Location — e.g. Bengaluru
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.job-search",
  "params": {
    "keywords": "machine learning",
    "location": "Bengaluru",
    "limit": 10
  }
}'
Group
linkedin.group
A LinkedIn group by id or URL.

5 credits · $0.002

Parameter	Type	Description
group_id	string, required	Group ID or URL — e.g. 12345
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.group",
  "params": {
    "group_id": "12345"
  }
}'
Group search
linkedin.group-search
Groups matching a keyword.

5 credits · $0.002

Parameter	Type	Description
q	string, required	Query — e.g. product management
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.group-search",
  "params": {
    "q": "product management",
    "limit": 10
  }
}'
Geo ID search
linkedin.geo-id-search
Resolve a location string to a LinkedIn geo id.

3 credits · $0.0012

Parameter	Type	Description
q	string, required	Location — e.g. Austin, Texas
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.geo-id-search",
  "params": {
    "q": "Austin, Texas"
  }
}'
Blended search
linkedin.search
People, companies, jobs, posts, and groups in one query.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Query — e.g. staff engineer
category	enum	Category (all, people, companies, jobs, posts, groups)
limit	number	Limit — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "linkedin.search",
  "params": {
    "q": "staff engineer",
    "category": "all",
    "limit": 10
  }
}'
YouTube API
Search, video metadata, comments, and channel uploads.

Search videos
youtube.search
Search videos by keyword.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Query — e.g. fastapi tutorial
sort	enum	Sort (relevance, date, views, rating)
limit	number	Limit — e.g. 8
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "youtube.search",
  "params": {
    "q": "fastapi tutorial",
    "sort": "relevance",
    "limit": 8
  }
}'
Video + comments
youtube.video
Metadata and comments for a video URL or id.

10 credits · $0.004

Parameter	Type	Description
url	string	URL or ID — e.g. https://www.youtube.com/watch?v=…
limit	number	Comments — e.g. 10
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "youtube.video",
  "params": {
    "url": "https://www.youtube.com/watch?v=…",
    "limit": 10
  }
}'
Channel uploads
youtube.channel
Recent uploads for a channel id.

10 credits · $0.004

Parameter	Type	Description
channel_id	string, required	Channel ID — e.g. UCxxxx
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "youtube.channel",
  "params": {
    "channel_id": "UCxxxx"
  }
}'
X API
Search posts and profiles. Top, latest, people, media, and lists.

Search
x.search
Search X. Tabs: top, latest, latest + top, people, media, lists. Filters: language, from, replying to, mentioning, conversation, dates, min likes, reposts, replies, links, photos, videos, quotes, verified, X Premium, skip replies, skip reposts, near, within, geocode, place.

10 credits · $0.004

Parameter	Type	Description
q	string	Words to search. Put a phrase in quotes. OR matches either side. A minus excludes a word, for example agents -bot. You can also type from:, to:, since:, until:, lang:, filter:links, filter:images, filter:videos, filter:quote, filter:verified, min_faves:, near:, within:, geocode:, place:, conversation_id:. Leave empty when another filter is set.
or_terms	string	Extra words or phrases, separated by commas. Combined with Query using OR. bitcoin, ethereum with query agents becomes (agents OR bitcoin OR ethereum).
tab	enum	top: most relevant posts. latest: newest posts. latest_top: runs top and latest and merges them, duplicates removed, slower because it is two searches. people: accounts instead of posts. media: posts with a photo or video. lists: X lists that match the query.
limit	number	How many posts or accounts to return. 1 to 100. Default 20, one page. Above 20 the same page is scrolled for more results.
lang	enum	Only posts in this language. Empty means any language. en English, es Spanish, pt Portuguese, ja Japanese, fr French, de German, it Italian, ar Arabic, hi Hindi, ko Korean, zh Chinese, ru Russian, tr Turkish, id Indonesian, nl Dutch, pl Polish, sv Swedish, th Thai, vi Vietnamese, uk Ukrainian, el Greek, he Hebrew, fa Persian, bn Bengali, ta Tamil, te Telugu, mr Marathi, ur Urdu, gu Gujarati, pa Punjabi, ml Malayalam, kn Kannada, or Odia, ne Nepali, si Sinhala, my Burmese, km Khmer, lo Lao, bo Tibetan, am Amharic, sw Swahili, ha Hausa, yo Yoruba, zu Zulu, af Afrikaans, cs Czech, da Danish, fi Finnish, no Norwegian, hu Hungarian, ro Romanian, bg Bulgarian, sr Serbian, hr Croatian, sk Slovak, sl Slovenian, lt Lithuanian, lv Latvian, et Estonian, is Icelandic, ga Irish, cy Welsh, eu Basque, ca Catalan, gl Galician, fil Filipino, ms Malay, tl Tagalog.
from_user	string	Only posts written by this handle. With or without @. Becomes from:handle.
to_user	string	Only replies sent to this handle. Becomes to:handle.
mentioning	string	Only posts that mention this handle. Becomes @handle.
conversation_id	string	Only replies in this conversation. A numeric id or a status URL. This searches replies. The thread endpoint walks parent posts instead.
since	string	Only posts on or after this date. Format YYYY-MM-DD. Becomes since:date.
until	string	Only posts before this date. Format YYYY-MM-DD. Becomes until:date.
min_likes	number	Only posts with at least this many likes. Becomes min_faves:N.
min_retweets	number	Only posts with at least this many reposts. Becomes min_retweets:N.
min_replies	number	Only posts with at least this many replies. Becomes min_replies:N.
links	enum	yes: only posts that contain a link (filter:links). no: do not filter on links.
images	enum	yes: only posts with a photo (filter:images). no: do not filter on photos. If photos and videos are both yes, a post must have both.
videos	enum	yes: only posts with a video (filter:videos). no: do not filter on video.
quotes	enum	yes: only quote posts (filter:quote). no: include original posts and quotes.
verified	enum	yes: only posts from legacy verified accounts (filter:verified). no: everyone. This is not the blue check.
blue	enum	yes: only posts from X Premium / Twitter Blue accounts (filter:blue_verified). no: everyone.
exclude_replies	enum	yes: drop replies (-filter:replies). no: include replies.
exclude_retweets	enum	yes: drop reposts (-filter:nativeretweets). no: include reposts.
near	string	Only posts geotagged near this place name. Example: San Francisco. Becomes near:"San Francisco". Pair it with Within.
within	enum	Radius around Near or Geocode. Requires one of those. 1mi, 5mi, 10mi, 15mi, 25mi, 50mi, 100mi, 1km, 5km, 10km, 25km, 50km, 100km.
geocode	string	Latitude, longitude, and radius. Example: 37.77,-122.41,10mi. Becomes geocode:37.77,-122.41,10mi.
place	string	Only posts tagged with this X place id. Becomes place:ID.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "x.search",
  "params": {
    "q": "agents",
    "or_terms": "bitcoin, ethereum",
    "tab": "latest",
    "limit": 20,
    "lang": "en",
    "from_user": "grok",
    "to_user": "jack",
    "mentioning": "openai",
    "conversation_id": "20",
    "since": "2026-01-01",
    "until": "2026-12-31",
    "min_likes": 50,
    "min_retweets": 2,
    "min_replies": 3,
    "links": "true",
    "images": "true",
    "videos": "true",
    "quotes": "true",
    "verified": "true",
    "blue": "true",
    "exclude_replies": "true",
    "exclude_retweets": "true",
    "near": "San Francisco",
    "within": "1mi",
    "geocode": "37.77,-122.41,10mi",
    "place": "abc123"
  }
}'
Profile
x.profile
One X profile. tab: posts, replies, highlights, articles, media, likes, followers, following, verified_followers, followers_you_follow, subscriptions, affiliates.

10 credits · $0.004

Parameter	Type	Description
username	string, required	jack or https://x.com/jack
tab	enum	posts, replies, highlights, articles, media, likes, followers, following, verified_followers, followers_you_follow, subscriptions, affiliates.
limit	number	1 to 20. Default 20.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "x.profile",
  "params": {
    "username": "jack",
    "tab": "replies",
    "limit": 20
  }
}'
Thread
x.thread
A public post and its parent replies. No login. id is a status id or URL. conversation full walks parents, none returns one post.

5 credits · $0.002

Parameter	Type	Description
id	string, required	20 or https://x.com/jack/status/20
conversation	enum	full walks parent replies. none returns only this post.
depth	number	0 to 20. Used when conversation is full.
lang	enum	en, es, ja, hi, fr, de, pt, ar.
features	enum	Default sends the public embed feature flags. off omits them.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "x.thread",
  "params": {
    "id": "20",
    "conversation": "none",
    "depth": 10,
    "lang": "es",
    "features": "off"
  }
}'
List
x.list
An X list. The id is resolved with the public oEmbed call, then the list is read with a logged-in session.

10 credits · $0.004

Parameter	Type	Description
list	string, required	1146654567674912769 or https://x.com/i/lists/1146654567674912769
tab	enum	posts, members, or followers.
limit	number	1 to 20. Default 20.
lang	enum	Passed to the public oEmbed call.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "x.list",
  "params": {
    "list": "1146654567674912769",
    "tab": "members",
    "limit": 20,
    "lang": "es"
  }
}'
Article
x.article
One X article, including the title, summary, and full text.

10 credits · $0.004

Parameter	Type	Description
article	string, required	https://x.com/thedankoe/article/2023779299367809063 or the id
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "x.article",
  "params": {
    "article": "https://x.com/thedankoe/article/2023779299367809063"
  }
}'
Facebook API
Public Ad Library search by country, keyword, or advertiser.

Ad search
facebook.ads
Public running ads by country, keyword, or advertiser page.

25 credits · $0.01

Parameter	Type	Description
q	string	Keyword — e.g. leads
country	string	Country — e.g. ALL
pageId	string	Advertiser page ID
activeStatus	string	Status — e.g. active
mediaType	string	Media — e.g. all
searchType	string	Keyword match — e.g. keyword_unordered
sort	string	Sort — e.g. impressions
limit	number	Limit — e.g. 20
cursor	string	Cursor
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "facebook.ads",
  "params": {
    "q": "leads",
    "country": "ALL",
    "activeStatus": "active",
    "mediaType": "all",
    "searchType": "keyword_unordered",
    "sort": "impressions",
    "limit": 20
  }
}'
Google API
Look up a person from an email address.

People lookup
google.people
Exact email match against a Google account session.

10 credits · $0.004

Parameter	Type	Description
email	string	Email — e.g. name@company.com
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "google.people",
  "params": {
    "email": "name@company.com"
  }
}'
Account lookup
google.account
Whether Google has an account for this email.

10 credits · $0.004

Parameter	Type	Description
email	string	Email — e.g. name@company.com
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "google.account",
  "params": {
    "email": "name@company.com"
  }
}'
Pinterest API
Suggested keywords from a seed. No login.

Autocomplete
pinterest.autocomplete
All suggested keywords for a seed.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Seed keyword — e.g. home office
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "pinterest.autocomplete",
  "params": {
    "q": "home office"
  }
}'
Pin search
pinterest.search
Ranked pins for a keyword, with position, image, title, and description.

15 credits · $0.006

Parameter	Type	Description
q	string, required	Keyword — e.g. home office
limit	number	Pins — e.g. 20
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "pinterest.search",
  "params": {
    "q": "home office",
    "limit": 20
  }
}'
Misc API
Email verification, image, video, speech, ChatGPT, and Reddit reports.

Email verify
misc.email-verify
Verify one address. Returns status, sub-status, and mail host.

10 credits · $0.004

Parameter	Type	Description
email	string, required	Email — e.g. ada@example.com
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.email-verify",
  "params": {
    "email": "ada@example.com"
  }
}'
Reddit report
misc.reddit-report
Report a post or comment to Reddit admins. This does not wait for a moderator.

10 credits · $0.004

Parameter	Type	Description
thing_id	string, required	Post or comment id — e.g. t3_ or t1_
site_reason	string, required	Site reason — e.g. This is spam
count	number	Reports — e.g. 1
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.reddit-report",
  "params": {
    "thing_id": "t3_ or t1_",
    "site_reason": "This is spam",
    "count": 1
  }
}'
Reddit report user
misc.reddit-report-user
Report a username to Reddit admins. The reason is one string, 100 characters max.

10 credits · $0.004

Parameter	Type	Description
user	string, required	Username — e.g. without u/
reason	string, required	Reason — e.g. This is spam
count	number	Reports — e.g. 1
details	string	Details — e.g. optional JSON string
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.reddit-report-user",
  "params": {
    "user": "without u/",
    "reason": "This is spam",
    "count": 1,
    "details": "optional JSON string"
  }
}'
Reddit vote
misc.reddit-vote
Upvote, downvote, or clear a vote. dir 1 is up, -1 is down, 0 clears it. The response includes likes from that same account.

10 credits · $0.004

Parameter	Type	Description
id	string, required	Post or comment id — e.g. t3_ or t1_
dir	number, required	Direction — e.g. 1
count	number	Votes — e.g. 1
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.reddit-vote",
  "params": {
    "id": "t3_ or t1_",
    "dir": 1,
    "count": 1
  }
}'
Reddit submit
misc.reddit-submit
Create a post. kind is self, link, image, video, or videogif. text for a text post, url for anything else.

10 credits · $0.004

Parameter	Type	Description
sr	string, required	Subreddit — e.g. test
title	string, required	Title — e.g. Hello
kind	string	Kind — e.g. self
text	string	Text — e.g. body for a self post
url	string	URL — e.g. https://example.com
nsfw	string	NSFW — e.g. false
spoiler	string	Spoiler — e.g. false
flair_id	string	Flair id
flair_text	string	Flair text
count	number	Posts — e.g. 1
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.reddit-submit",
  "params": {
    "sr": "test",
    "title": "Hello",
    "kind": "self",
    "text": "body for a self post",
    "url": "https://example.com",
    "nsfw": "false",
    "spoiler": "false",
    "count": 1
  }
}'
Reddit comment
misc.reddit-comment
Comment on a post or reply to a comment. thing_id is t3_ or t1_.

10 credits · $0.004

Parameter	Type	Description
thing_id	string, required	Parent id — e.g. t3_ or t1_
text	string, required	Text — e.g. comment
sr	string	Subreddit — e.g. SupplementZero
count	number	Comments — e.g. 1
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.reddit-comment",
  "params": {
    "thing_id": "t3_ or t1_",
    "text": "comment",
    "sr": "SupplementZero",
    "count": 1
  }
}'
Reddit subscribe
misc.reddit-subscribe
Subscribe or leave a subreddit. Post and comment also subscribe first when the account is allowed.

5 credits · $0.002

Parameter	Type	Description
sr	string, required	Subreddit — e.g. SupplementZero
action	string	Action — e.g. sub
count	number	Accounts — e.g. 1
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.reddit-subscribe",
  "params": {
    "sr": "SupplementZero",
    "action": "sub",
    "count": 1
  }
}'
Captcha
misc.captcha
Pick a type. The form shows that type's fields. Image and grid come back as text. Everything else comes back as a token.

8 credits · $0.0032

Parameter	Type	Description
type	enum	Type (recaptcha-v3, recaptcha-v3-enterprise, recaptcha-v2, recaptcha-v2-invisible, recaptcha-v2-enterprise, turnstile, cloudflare-challenge, geetest-v3, geetest-v4, image, grid, bls, captchafox, friendly, lemin, hcaptcha, hcaptcha-enterprise)
page_url	string, required	For: recaptcha-v3,recaptcha-v3-enterprise,recaptcha-v2,recaptcha-v2-invisible,recaptcha-v2-enterprise,turnstile,cloudflare-challenge,geetest-v3,geetest-v4,captchafox,friendly,lemin,hcaptcha,hcaptcha-enterprise. Page URL — e.g. https://example.com/form
site_key	string, required	For: recaptcha-v3,recaptcha-v3-enterprise,recaptcha-v2,recaptcha-v2-invisible,recaptcha-v2-enterprise,turnstile,captchafox,friendly,hcaptcha,hcaptcha-enterprise. Site key — e.g. site key
action	string	For: recaptcha-v3,recaptcha-v3-enterprise,turnstile. Action — e.g. verify
mode	enum	For: recaptcha-v3,recaptcha-v3-enterprise,recaptcha-v2,recaptcha-v2-invisible,recaptcha-v2-enterprise. Mode (fast, browser)
image	string, required	For: image,grid,bls. Image — e.g. https://… or base64
comment	string	For: grid,bls. Question — e.g. select all the buses
rows	number	For: grid. Rows — e.g. 3
cols	number	For: grid. Columns — e.g. 3
numeric	enum	For: image. Characters (1, 2)
case_sensitive	enum	For: image. Case (1)
gt	string, required	For: geetest-v3,geetest-v4. gt / captcha id — e.g. gt value
challenge	string, required	For: geetest-v3. Challenge — e.g. challenge value
api_server	string	For: geetest-v3. API server
captcha_id	string, required	For: lemin. Captcha id — e.g. captcha id
div_id	string	For: lemin. Div id
rqdata	string	For: hcaptcha,hcaptcha-enterprise. rqdata — e.g. enterprise payload, if the page gives one
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.captcha",
  "params": {
    "type": "recaptcha-v3",
    "page_url": "https://example.com/form",
    "site_key": "site key",
    "action": "verify",
    "mode": "fast"
  }
}'
Image
misc.image
Generate or edit an image with Grok Imagine Image 2.0.

250 credits · $0.1

Parameter	Type	Description
prompt	string, required	Prompt — e.g. a red cube on a white table
image	string	Image URL — e.g. optional, edits this image
model	enum	Model (grok-imagine-image-2.0, grok-imagine-image, grok-imagine-image-quality)
aspect_ratio	enum	Aspect ratio (1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 21:9, 5:2, auto)
resolution	enum	Resolution (1k, 2k)
quality	enum	Quality (low, medium, auto)
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.image",
  "params": {
    "prompt": "a red cube on a white table",
    "image": "optional, edits this image",
    "model": "grok-imagine-image-2.0",
    "aspect_ratio": "1:1",
    "resolution": "1k",
    "quality": "low"
  }
}'
Video
misc.video
Text or image to video with Grok Imagine Video 1.5. Returns a video URL.

2200 credits · $0.88

Parameter	Type	Description
prompt	string, required	Prompt — e.g. a rocket lifting off at dusk
image	string	Image URL — e.g. optional, animates this image
model	enum	Model (grok-imagine-video-1.5, grok-imagine-video-1.5-lite, grok-imagine-video)
duration	number	Seconds — e.g. 6
aspect_ratio	enum	Aspect ratio (16:9, 9:16, 1:1, 4:3, 3:4, 3:2, 2:3, 21:9, 5:2)
resolution	enum	Resolution (480p, 720p, 1080p)
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.video",
  "params": {
    "prompt": "a rocket lifting off at dusk",
    "image": "optional, animates this image",
    "model": "grok-imagine-video-1.5",
    "duration": 6,
    "aspect_ratio": "16:9",
    "resolution": "480p"
  }
}'
Video status
misc.video-status
Poll a video that is still rendering.

0 credits · $0

Parameter	Type	Description
request_id	string, required	Request id
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.video-status",
  "params": {
    "request_id": "value"
  }
}'
Speech
misc.speech
Text to speech. Returns MP3 audio as base64.

20 credits · $0.008

Parameter	Type	Description
text	string, required	Text — e.g. Hello from ApiAlt.
voice_id	string	Voice — e.g. eve
language	string	Language — e.g. en
speed	number	Speed — e.g. 1
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.speech",
  "params": {
    "text": "Hello from ApiAlt.",
    "voice_id": "eve",
    "language": "en",
    "speed": 1
  }
}'
Midjourney
misc.midjourney
Imagine a 4-image grid. Put Midjourney flags in the prompt, such as --v 8.2.

400 credits · $0.16

Parameter	Type	Description
prompt	string, required	Prompt — e.g. a red apple on a white background --v 8.2
mode	enum	Mode (relaxed, fast, turbo)
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.midjourney",
  "params": {
    "prompt": "a red apple on a white background --v 8.2",
    "mode": "relaxed"
  }
}'
Midjourney status
misc.midjourney-status
Poll a Midjourney job that is still rendering.

0 credits · $0

Parameter	Type	Description
job_id	string, required	Job id
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.midjourney-status",
  "params": {
    "job_id": "value"
  }
}'
Text models
misc.claude
One prompt, one reply. Claude, GPT-6.2 Astra, Gemini 4, Grok 4.7, Grok 4.6, DeepSeek V4.1 Flash, and Jev 1.13. OpenAI-compatible at https://api.apialt.com/v1 with your ApiAlt key.

80 credits · $0.032

Parameter	Type	Description
prompt	string, required	Prompt — e.g. What is 3+3?
model	enum	Model (gpt-6.2-astra, gpt-6.2-astra-pro, gemini-4-hydrogen, gemini-4-neon, gemini-4-carbon, gemini-4-argon, claude-sonnet-5-5, claude-haiku-5-5, claude-opus-5-5, claude-fable-5-2, claude-sonnet-4-6, claude-opus-4-6, claude-haiku-4-5, deepseek-v4.1-flash, jev-1.13, grok-4.7, grok-4.6)
effort	enum	Effort (low, medium, high, xhigh)
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.claude",
  "params": {
    "prompt": "What is 3+3?",
    "model": "gpt-6.2-astra",
    "effort": "low"
  }
}'
Antigravity completion
misc.antigravity
Gemini 4 via the Antigravity CLI account. Separate from the Gemini website completion.

80 credits · $0.032

Parameter	Type	Description
prompt	string, required	Prompt — e.g. Reply with the single word pong.
model	string	Model — e.g. gemini-4-neon
effort	string	Effort — e.g. xhigh
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.antigravity",
  "params": {
    "prompt": "Reply with the single word pong.",
    "model": "gemini-4-neon",
    "effort": "xhigh"
  }
}'
ChatGPT completion
misc.chatgpt-completions
One prompt, one reply, from the ChatGPT website account. Separate from the Astra gateway.

80 credits · $0.032

Parameter	Type	Description
prompt	string, required	Prompt — e.g. What is 3+3?
model	string	Model — e.g. gpt-6.2-astra-wm
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.chatgpt-completions",
  "params": {
    "prompt": "What is 3+3?",
    "model": "gpt-6.2-astra-wm"
  }
}'
ChatGPT chat
misc.chatgpt-chat
Chat with the ChatGPT website account. Send a prompt, or a messages array from the API.

80 credits · $0.032

Parameter	Type	Description
prompt	string, required	Prompt — e.g. What is 3+3?
model	string	Model — e.g. gpt-6.2-astra-wm
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.chatgpt-chat",
  "params": {
    "prompt": "What is 3+3?",
    "model": "gpt-6.2-astra-wm"
  }
}'
ChatGPT image
misc.chatgpt-image
Generate an image with the ChatGPT website account. Returns a PNG as base64.

250 credits · $0.1

Parameter	Type	Description
prompt	string, required	Prompt — e.g. a red circle on white
image	string	Reference — e.g. optional URL or base64, edits this image
model	enum	Model (gpt-6-instant, gpt-image-2.6-sunburst)
size	enum	Size (auto, 1024x1024, 1536x1024, 1024x1536)
quality	enum	Quality (auto, low, medium, high)
n	enum	Count (1, 2, 3, 4)
background	enum	Background (auto, opaque, transparent)
output_format	enum	Format (png, jpeg, webp)
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "misc.chatgpt-image",
  "params": {
    "prompt": "a red circle on white",
    "image": "optional URL or base64, edits this image",
    "model": "gpt-6-instant",
    "size": "auto",
    "quality": "auto",
    "n": "1",
    "background": "auto",
    "output_format": "png"
  }
}'
Reddit API
Search public posts by keyword, date, author, domain, or flair.

Search
reddit.search
Search posts. sort: new, hot, top, comments, relevance. t: hour, day, week, month, year, all. In q: quotes for a phrase, AND, OR, NOT, subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. The same filters are fields.

10 credits · $0.004

Parameter	Type	Description
q	string	Words, a phrase in quotes, AND, OR, NOT. Operators: subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. Or use the fields below.
sort	enum	new (default), hot, top, comments, relevance.
limit	number	1 to 100. Default 25.
t	enum	hour, day, week, month, year, all. Empty means no time filter.
author	string	Author — e.g. author:username
domain	string	Domain — e.g. site:example.com
flair	string	Flair — e.g. flair:Discussion
subreddit	string	Subreddit — e.g. subreddit:SaaS
title	string	Title contains — e.g. title:automation
body	string	Body contains — e.g. selftext:automation
url	string	URL contains — e.g. url:example.com
post_type	enum	text is self:true. link is self:false. Empty means both.
nsfw	enum	no hides NSFW. yes only NSFW. Empty means no NSFW filter.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.search",
  "params": {
    "q": "skincare serum",
    "sort": "hot",
    "limit": 25,
    "t": "hour",
    "author": "author:username",
    "domain": "site:example.com",
    "flair": "flair:Discussion",
    "subreddit": "subreddit:SaaS",
    "title": "title:automation",
    "body": "selftext:automation",
    "url": "url:example.com",
    "post_type": "text",
    "nsfw": "no"
  }
}'
Feeds
reddit.feed
Front page, r/all, and r/popular. No keyword. Best, hot, new, top, rising, or controversial.

10 credits · $0.004

Parameter	Type	Description
feed	enum	hot (default), best, new, top, rising, controversial.
source	enum	home (default), all, popular.
limit	number	1 to 100. Default 25.
t	enum	hour, day, week, month, year, all. Empty means no time filter.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.feed",
  "params": {
    "feed": "best",
    "source": "all",
    "limit": 25,
    "t": "hour"
  }
}'
Subreddit search
reddit.subreddit-search
Search inside one subreddit. sort: relevance, hot, new, top, comments. In q: quotes, AND, OR, NOT, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. The same filters are fields.

10 credits · $0.004

Parameter	Type	Description
subreddit	string, required	One name, with or without r/.
q	string	Words, a phrase in quotes, AND, OR, NOT. Operators: subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. Or use the fields below.
sort	enum	relevance (default), hot, new, top, comments.
limit	number	1 to 100. Default 25.
t	enum	hour, day, week, month, year, all. Empty means no time filter.
author	string	Author — e.g. author:username
domain	string	Domain — e.g. site:example.com
flair	string	Flair — e.g. flair:Discussion
title	string	Title contains — e.g. title:automation
body	string	Body contains — e.g. selftext:automation
url	string	URL contains — e.g. url:example.com
post_type	enum	text is self:true. link is self:false. Empty means both.
nsfw	enum	no hides NSFW. yes only NSFW. Empty means no NSFW filter.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.subreddit-search",
  "params": {
    "subreddit": "python",
    "q": "async",
    "sort": "hot",
    "limit": 25,
    "t": "hour",
    "author": "author:username",
    "domain": "site:example.com",
    "flair": "flair:Discussion",
    "title": "title:automation",
    "body": "selftext:automation",
    "url": "url:example.com",
    "post_type": "text",
    "nsfw": "no"
  }
}'
Subreddit feed
reddit.subreddit-feed
One subreddit or several joined with +. feed: default, hot, new, top, rising, controversial, comments, sticky. A query searches them. In q: quotes, AND, OR, NOT, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no.

10 credits · $0.004

Parameter	Type	Description
subreddit	string, required	One name, or several joined with +.
feed	enum	hot (default), default, new, top, rising, controversial, comments, sticky.
q	string	Words, a phrase in quotes, AND, OR, NOT. Operators: subreddit:, author:, title:, selftext:, site:, url:, flair:, self:true, self:false, nsfw:yes, nsfw:no. Or use the fields below.
sort	enum	Used when a query is set. relevance (default), hot, new, top, comments.
author	string	Author — e.g. author:username
domain	string	Domain — e.g. site:example.com
flair	string	Flair — e.g. flair:Discussion
title	string	Title contains — e.g. title:automation
body	string	Body contains — e.g. selftext:automation
url	string	URL contains — e.g. url:example.com
post_type	enum	text is self:true. link is self:false. Empty means both.
nsfw	enum	no hides NSFW. yes only NSFW. Empty means no NSFW filter.
t	enum	hour, day, week, month, year, all. Empty means no time filter.
limit	number	1 to 100. Default 25.
num	enum	1 or 2. Which stickied post. Default 1.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.subreddit-feed",
  "params": {
    "subreddit": "python+news",
    "feed": "default",
    "q": "email marketing AND automation NOT spam",
    "sort": "hot",
    "author": "author:username",
    "domain": "site:example.com",
    "flair": "flair:Discussion",
    "title": "title:automation",
    "body": "selftext:automation",
    "url": "url:example.com",
    "post_type": "text",
    "nsfw": "no",
    "t": "hour",
    "limit": 25,
    "num": "1"
  }
}'
Post
reddit.post
One post and its comments, a sort, a single thread, more replies, duplicates, several ids, or posts linking to a URL.

10 credits · $0.004

Parameter	Type	Description
id	string	One post id, one comment id, or several comma-separated.
subreddit	string	Subreddit — e.g. python
sort	enum	confidence (best), top, new, old, controversial, qa, suggested. Empty uses Reddit's default.
depth	enum	0 to 10 nested replies. Empty uses Reddit's default.
limit	number	1 to 100. Default 25.
comment	string	Focus one comment thread.
context	enum	0 to 8 parent comments around the focused comment.
children	string	Collapsed reply ids from a more object. Needs the post id.
url	string	Posts that link to this URL.
metadata	enum	1 returns the post or comment without the thread.
duplicates	enum	1 returns crossposts of the post.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.post",
  "params": {
    "id": "t3_ or t1_, comma for several",
    "subreddit": "python",
    "sort": "confidence",
    "depth": "0",
    "limit": 25,
    "comment": "t1_",
    "context": "0",
    "children": "comment ids, comma separated",
    "url": "https://example.com/story",
    "metadata": "1",
    "duplicates": "1"
  }
}'
Community
reddit.community
Find subreddits, or read one: about, rules, moderators, flair, wiki, and the rest. Search sort is relevance or activity.

10 credits · $0.004

Parameter	Type	Description
q	string	Keyword for search, names, metadata, or autocomplete.
view	enum	search, names, metadata, popular, new, default, recommend, autocomplete, autocomplete_v2, about, rules, moderators, sidebar, traffic, post_flair, user_flair, requirements, submit, wiki, pages, revisions, discussions, stylesheet, emojis. Empty picks search when q is set, otherwise about.
subreddit	string	One name. recommend accepts several joined with +.
sort	enum	relevance (default) or activity. Community search only.
page	string	Wiki page name. Default index. discussions requires a page.
limit	number	1 to 100. Default 25.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.community",
  "params": {
    "q": "python",
    "view": "search",
    "subreddit": "python",
    "sort": "activity",
    "page": "index",
    "limit": 25
  }
}'
User
reddit.user
Find users, or read one profile: about, posts, comments, overview, custom feeds, and username availability.

10 credits · $0.004

Parameter	Type	Description
username	string	With or without u/.
q	string	User search keyword.
view	enum	search, popular, new, about, available, trophies, ids, multis, overview, submitted, comments. Empty picks search when q is set, ids when ids is set, otherwise about.
sort	enum	new (default), hot, top, controversial. Used by overview, submitted, and comments.
t	enum	hour, day, week, month, year, all. Empty means no time filter.
ids	string	Account ids, comma-separated. t2_ is optional.
limit	number	1 to 100. Default 25.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "reddit.user",
  "params": {
    "username": "spez",
    "q": "spez",
    "view": "search",
    "sort": "hot",
    "t": "hour",
    "ids": "t2_, comma for several",
    "limit": 25
  }
}'
Web Search API
Google web search, Google News, Google Images, Google AI Mode, Google AI Overview, Google Ads, Google Ads Transparency, and Google Autocomplete.

Google search
web.search
One normal Google results page. Same parameters as a web search: query, location, language, device, date, and advanced filters.

10 credits · $0.004

Parameter	Type	Description
q	string, required	Operators work: site:, intitle:, inurl:, filetype:, OR, and a minus to exclude.
location	string	City-level origin. Not with uule or lat/lon.
uule	string	Google uule. Not with location or lat/lon.
lat	string	Required with lon.
lon	string	Required with lat.
radius	number	Desktop 1-199. Mobile and tablet 1-1000.
gl	enum	Two-letter country. The API also accepts any other ISO code.
hl	enum	Interface language.
google_domain	string	google.com, google.co.in, google.co.uk, google.fr, google.de.
device	enum	desktop is the default.
num	number	1 to 100. Default 10.
start	number	0, 10, 20.
tbs	string	qdr:h hour, qdr:d day, qdr:w week, qdr:m month, qdr:y year. Other tbs values work too.
safe	enum	active hides adult results.
nfpr	enum	1 drops results from the auto-corrected spelling.
filter	enum	Google's similar-results filter.
tbm	enum	Empty is normal web search.
udm	string	14 is the web tab. Leave empty for the normal page.
lr	string	lang_en or lang_en|lang_hi.
cr	string	countryUS or countryUS|countryIN.
as_epq	string	Results must contain this phrase.
as_oq	string	OR words.
as_eq	string	None of these words.
as_q	string	Added to the query.
as_sitesearch	string	Limit to one site.
as_lq	string	Pages that link to this URL.
as_qdr	enum	Advanced date window.
as_nlo	string	Low end of a number range.
as_nhi	string	High end of a number range.
as_filetype	string	pdf, doc, xls, ppt.
as_occt	enum	Where the words must appear.
ludocid	string	Google place id.
kgmid	string	Entity id.
lsig	string	Forces the map in the knowledge graph.
output	enum	json is the parsed page. html adds the raw page.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Accepted. Every call already fetches a fresh page.
zero_trace	enum	Drops the Google URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.search",
  "params": {
    "q": "emailverifier"
  }
}'
Google News
web.news
Headlines from news.google.com. Search, or open a topic, publication, section, or story.

10 credits · $0.004

Parameter	Type	Description
q	string	Optional when a topic, publication, section, story, or kgmid is set. site: and when: work.
gl	enum	Two-letter country.
hl	enum	Interface language.
topic_token	string	From menu_links or a /topics/ URL. Not with q.
publication_token	string	From a /publications/ URL. Not with q.
section_token	string	Sub-section. Can be used with a topic or publication token.
story_token	string	Full coverage of one story. Not with q.
kgmid	string	Must be used alone. Starts with /m/ or /g/.
so	enum	0 relevance, 1 date.
output	enum	json is the parsed feed. html adds the raw feed.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the one-minute cache.
zero_trace	enum	Drops the Google News URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.news",
  "params": {
    "q": "emailverifier"
  }
}'
Google Images
web.images
Image results from Google. Original file, source page, and size.

10 credits · $0.004

Parameter	Type	Description
q	string	Image search. site:, inurl:, and intitle: work.
location	string	City-level origin. Not with uule.
uule	string	Encoded location. Not with location.
google_domain	string	google.com, google.co.uk, google.co.in.
gl	enum	Two-letter country.
hl	enum	Interface language.
cr	string	countryUS or countryUS|countryCA.
period_unit	enum	Not with start_date or end_date.
period_value	string	How many period units. Default 1.
start_date	string	YYYYMMDD. Not with period.
end_date	string	YYYYMMDD. Not with period.
chips	string	From suggested_searches.
tbs	string	Raw filter. Wrapper params override the matching part.
uds	string	Filter token from a suggested search.
imgar	enum	Overrides tbs iar.
imgsz	enum	Large, medium, icon, or an exact size.
image_color	enum	Overrides tbs ic and isc.
image_type	enum	Overrides tbs itp.
licenses	enum	Overrides tbs sur.
safe	enum	active blurs explicit images.
nfpr	enum	1 excludes auto-corrected results.
filter	enum	1 hides very similar images.
ijn	string	0 to 99.
device	enum	desktop, tablet, or mobile.
output	enum	json is parsed. html adds the raw page.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the short cache.
zero_trace	enum	Drops the Google Images URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.images",
  "params": {
    "q": "red sports car"
  }
}'
Google AI Mode
web.ai-mode
Answers from Google AI Mode, with citations.

10 credits · $0.004

Parameter	Type	Description
q	string	Question or prompt.
gl	enum	Two-letter country.
hl	enum	Interface language.
location	string	City-level origin. Not with uule.
uule	string	Encoded location. Not with location.
google_domain	string	Google host.
continuable	enum	Return a token for a follow-up question.
subsequent_request_token	string	From a previous continuable response. Send a new query with it.
image_url	string	Optional image used as context.
device	enum	desktop, tablet, or mobile.
output	enum	json, raw html, or markdown.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the short cache.
zero_trace	enum	Drops the Google AI Mode URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.ai-mode",
  "params": {
    "q": "what is coffee"
  }
}'
Google AI Overview
web.ai-overview
AI Overview from the Google results page, with citations.

10 credits · $0.004

Parameter	Type	Description
q	string	Question. Or send page_token from a web search instead.
page_token	string	ai_overview.page_token from web search. Use it immediately. Expires in about a minute.
gl	enum	Two-letter country. uk is accepted as gb.
hl	enum	Interface language.
location	string	City-level origin. Not with uule.
uule	string	Encoded location. Not with location.
google_domain	string	Google host.
output	enum	json, raw html, or markdown.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the short cache.
zero_trace	enum	Drops the Google AI Overview URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.ai-overview",
  "params": {
    "q": "coffee"
  }
}'
Google Ads
web.ads
Search ads, shopping ads, and local service ads from Google.

10 credits · $0.004

Parameter	Type	Description
q	string	What you would type into Google.
location	string	Required unless uule is set. City-level origin.
uule	string	Encoded location. Not with location.
ads_type	enum	all, search ads, shopping ads, or local service ads.
gl	enum	Two-letter country. uk is accepted as gb.
hl	enum	Interface language.
google_domain	string	Google host.
safe	enum	active blurs adult results. off does not.
nfpr	enum	1 drops Google's spelling correction.
device	enum	desktop, tablet, or mobile.
output	enum	json, raw html, or markdown.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the short cache.
zero_trace	enum	Drops the Google URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.ads",
  "params": {
    "q": "running shoes",
    "location": "Austin, Texas, United States"
  }
}'
Google Ads Transparency
web.ads-transparency
Ad creatives from the Google Ads Transparency Center by domain or advertiser id.

10 credits · $0.004

Parameter	Type	Description
text	string	Domain, brand, or keyword. Required unless advertiser_id is set.
advertiser_id	string	AR id from an advertiser URL. Comma-separated for up to 10.
region	string	US, IN, GB, anywhere, or a numeric region such as 2840.
platform	enum	PLAY, MAPS, SEARCH, SHOPPING, or YOUTUBE.
creative_format	enum	text, image, or video.
start_date	string	YYYYMMDD. Ads shown on or after this day.
end_date	string	YYYYMMDD. Ads shown on or before this day.
num	string	1 to 100. Default 40.
next_page_token	string	Token from pagination.next_page_token.
get_advertiser	enum	Needs a single advertiser_id. Adds name and country.
political_ads	enum	Not supported yet. true returns 400.
output	enum	json, raw response, or markdown.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the short cache.
zero_trace	enum	Drops the Transparency Center URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.ads-transparency",
  "params": {
    "text": "nike.com"
  }
}'
Google Autocomplete
web.autocomplete
Google search suggestions for a partial query.

10 credits · $0.004

Parameter	Type	Description
q	string	Partial query. Completions are generated for this text.
gl	enum	Two-letter country. uk is accepted as gb.
hl	enum	Interface language.
client	enum	Which Google autocomplete client to mimic.
cp	string	Cursor position from 0 to the length of q. Empty means the end of q.
output	enum	json, raw response, or markdown.
json_restrictor	string	Comma-separated top-level fields to keep.
no_cache	enum	Bypass the short cache.
zero_trace	enum	Drops the Google Autocomplete URL from the response.
Example

curl -X POST 'https://app.apialt.com/api/v1/run' \
  -H 'X-API-Key: YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
  "api": "web.autocomplete",
  "params": {
    "q": "coffee"
  }
}'