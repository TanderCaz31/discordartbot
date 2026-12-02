const axios = require("axios");
require("dotenv").config();
const { log } = require("./logger");

const API_URL = "https://danbooru.donmai.us";
const RATING_TAG = "rating%3Ageneral";
const POSTS_PER_PAGE = 200;

// Cloudflare blocks clients with no User-Agent or a fake browser one
const api = axios.create({
    baseURL: API_URL,
    headers: { "User-Agent": "discord-image-bot/1.0" }
});

const web = {
    getMonthlyAverage: async function(charTag) {
        let posts = await web.getPostsBeforeLimit(charTag, "1month");
        if (posts.length === 0) return 8; // minimum of 8

        let totalScore = 0;
        for (const post of posts) {
            totalScore += post.score;
        }

        // At 300 posts in the last month, will give a 1.7x boost to the threshold to pass before posting
        const multiplier = 1.0 + (posts.length / 300) * 0.7;
        return Math.floor(multiplier * totalScore / posts.length);
    },

    // Creates an array of objects having ".id" as the post ID and ".score" as the post score
    getPostsBeforeLimit: async function(charTag, limit) {
        let page = 1;
        let posts = [];
        let response;

        do {
            await delay();
            response = await api.get(`/posts.json?page=${page++}&limit=${POSTS_PER_PAGE}&tags=${charTag}+${RATING_TAG}+age%3A..${limit}`);

            posts = posts.concat(web.getPostData(response))
        } while (response.data.length === POSTS_PER_PAGE);

        return posts;
    },

    getAllPostData: async function(postId, charTag) {
        try {
            await delay();
            const response = await api.get(`/posts/${postId}.json`);

            return {id: postId,
                score: response.data.score,
                uploadDate: response.data.created_at,
                websiteUrl: `https://safebooru.donmai.us/posts/${postId}`,
                imageUrl: response.data.file_url,
                char: charTag,
                tags: response.data.tag_string.split(" ")
            };
        } catch (e) {
            await log(`ERR: Couldn't get all data for post ${postId}`);
        }
    },

    postHasBannedTags: async function(post){
        const bannedTagsArr = process.env.BANNED_TAGS.split(" ");
        let bannedCheck = post.tags.some(tag => bannedTagsArr.includes(tag));
        await log(`Post ${post.id} is new and passes the score requirement, does it have banned tags? ${bannedCheck}`);

        return bannedCheck;
    },

    // Returns an array of objects representing all posts in the given API page, saving their id, score and tags
    getPostData: function(response) {
        return response.data
            .filter(post => post.id && post.file_url && !post.is_deleted)
            .map(post => ({
                id: String(post.id),
                score: post.score,
                tags: post.tag_string.split(" ")
            }));
    },

    getImageSize: async function(imageUrl) {
        await log(`Trying to get image size at <${imageUrl}>`);
        await delay();
        try {
            const response = await axios.head(imageUrl);
            return parseInt(response.headers['content-length'], 10);
        } catch (e) {
            console.error(`Failed to fetch file size for URL: ${imageUrl}`, e);
            return false;
        }
    }
}

// Waits for half a second
async function delay() {
    return new Promise(resolve => setTimeout(resolve, 500));
}

module.exports = web;