// ==UserScript==
// @name         GeoGuessr API Logger
// @namespace    https://geoguessr.com
// @version      1.1
// @description  Logs requests made to geoguessr.com and stores them with method, query params, and body. Made to discover new endpoints easily
// @author       Snador
// @match        https://www.geoguessr.com/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const STORAGE_KEY = '__geoguessr_api_log';
    const API_PREFIX = 'https://www.geoguessr.com/api/';

    const ID_PATTERNS = [
        /^[0-9a-f]{24}$/i, // Mongo ObjectId
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, // UUID
        /^[0-9]+$/, // numeric id
        /^(?=.*[0-9])[a-zA-Z0-9_-]{10,}$/, // long token with a digit
        /^(?=.*[a-z])(?=.*[A-Z])[a-zA-Z0-9_-]{10,}$/, // long mixed-case token (e.g. pano/clue ids)
    ];

    // Load existing data from localStorage
    let apiLog = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');

    function normalizeSegment(seg) {
        return ID_PATTERNS.some(p => p.test(seg)) ? ':id' : seg;
    }

    function normalizeURL(url) {
        try {
            const u = new URL(url);
            u.hash = '';
            u.search = '';
            u.pathname = u.pathname.split('/').map(normalizeSegment).join('/');
            return u.toString();
        } catch {
            return url;
        }
    }

    function updateLog(method, url, query, body) {
        const key = `${method.toUpperCase()} ${normalizeURL(url)}`;

        if (!apiLog[key]) {
            apiLog[key] = { queryParams: {}, bodies: [] };
        }

        const existing = apiLog[key];

        // Update query parameters
        for (const [k, v] of Object.entries(query)) {
            if (!(k in existing.queryParams)) {
                existing.queryParams[k] = v;
            }
        }

        // Avoid duplicates in body payloads
        const bodyString = JSON.stringify(body);
        if (bodyString !== '{}' && !existing.bodies.includes(bodyString)) {
            existing.bodies.push(bodyString);
        }

        localStorage.setItem(STORAGE_KEY, JSON.stringify(apiLog, null, 2));
    }

    function parseQuery(url) {
        try {
            const u = new URL(url);
            const query = {};
            u.searchParams.forEach((v, k) => query[k] = v);
            return query;
        } catch {
            return {};
        }
    }

    function parseBody(body) {
        try {
            if (typeof body === 'string') {
                return JSON.parse(body);
            } else if (body instanceof FormData) {
                const obj = {};
                for (const pair of body.entries()) {
                    obj[pair[0]] = pair[1];
                }
                return obj;
            } else if (body && typeof body === 'object') {
                return body;
            }
        } catch {
            // ¯\_(ツ)_/¯
        }
        return {};
    }

    // Monkeypatch fetch
    const originalFetch = window.fetch;
    window.fetch = async function (...args) {
        const [resource, config = {}] = args;
        const method = (config.method || 'GET').toUpperCase();
        const url = (typeof resource === 'string') ? resource : resource.url;

        if (url.startsWith(API_PREFIX)) {
            const query = parseQuery(url);
            const body = await (async () => {
                if (!config.body) return {};
                try {
                    const cloned = config.body instanceof ReadableStream
                        ? config.body
                        : config.body;
                    return parseBody(cloned);
                } catch {
                    return {};
                }
            })();
            updateLog(method, url, query, body);
        }

        return originalFetch.apply(this, args);
    };

    // Monkeypatch XMLHttpRequest
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        this._apiLoggerData = { method, url };
        return originalOpen.call(this, method, url, ...rest);
    };

    XMLHttpRequest.prototype.send = function (body) {
        this.addEventListener('load', () => {
            if (this._apiLoggerData?.url?.startsWith(API_PREFIX)) {
                const query = parseQuery(this._apiLoggerData.url);
                updateLog(
                    this._apiLoggerData.method,
                    this._apiLoggerData.url,
                    query,
                    parseBody(body)
                );
            }
        });
        return originalSend.call(this, body);
    };

    console.log('[GeoGuessr API Logger] Initialized. Check localStorage["__geoguessr_api_log"]');
})();
