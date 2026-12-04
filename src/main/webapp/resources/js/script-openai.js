const addToTranscript = (who, text) => {
    const transcript = document.querySelector('#transcript');
    const name = (who === "User") ? username : who;

    // Create the new entry element
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = createTranscriptEntry(who, name, text);
    const newEntry = tempDiv.firstElementChild;

    // Append the new entry
    transcript.appendChild(newEntry);

    // Only scroll to beginning of AI responses (within transcript container only)
    if (who === "AI") {
        transcript.scrollTop = newEntry.offsetTop - transcript.offsetTop;
    }
};

// Display name and avatar icon for each kind of message
const ENTRY_STYLES = {
    User: { label: "You", icon: "fa-user" },
    AI: { label: "SCGE", icon: "fa-dna" },
    SCGE: { label: "SCGE", icon: "fa-circle-info" }
};

const escapeHtml = (text) => String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const createTranscriptEntry = (who, name, text) => {
    const style = ENTRY_STYLES[who] || { label: name, icon: "fa-comment" };
    // User text is shown as typed; AI and SCGE text is already HTML
    const body = (who === "User") ? escapeHtml(text) : text;
    return `
    <div class="${who}Entry chat-msg">
        <div class="msg-avatar"><i class="fa-solid ${style.icon}"></i></div>
        <div class="msg-main">
            <div class="msg-author">${style.label}</div>
            <div class="msg-body">${body}</div>
        </div>
    </div>`;
};

const handleResponse = (response) => {
    // Hide typing indicator
    hideTypingIndicator();

    // Same order as dev server: marked first, then links
    let enhancedAnswer = marked.parse(removeDuplicateSourceList(response.answer));
    enhancedAnswer = convertNCTToLinks(enhancedAnswer);
    enhancedAnswer = convertMdToLinks(enhancedAnswer);
    enhancedAnswer = boldSourcesUsed(enhancedAnswer);
    enhancedAnswer = cleanupClinicalTrialSources(enhancedAnswer);
    addToTranscript("AI", enhancedAnswer);
};
// Function to convert NCT IDs to clickable links
const convertNCTToLinks = (text) => {
    // Pattern to match NCT IDs (NCT followed by 8 digits)
    const nctPattern = /\b(NCT\d{8})\b/g;

    return text.replace(nctPattern, (match, nctId) => {
        // Trial pages on the server the chatbot runs on (dev when run elsewhere, e.g. localhost)
        const host = window.location.hostname;
        const baseUrl = host.endsWith('scge.mcw.edu') ? `https://${host}` : 'https://dev.scge.mcw.edu';
        const url = `${baseUrl}/platform/data/report/clinicalTrials/${nctId}`;
        return `<a href="${url}" target="_blank">${nctId}</a>`;
    });
};

// Function to convert [[filename]] markers to clickable document links
const convertMdToLinks = (text) => {
    // Pattern to match [[filename]] markers from backend
    // Supports filenames with spaces, parentheses, hyphens, etc.
    const mdPattern = /\[\[([^\]]+)\]\]/g;

    return text.replace(mdPattern, (match, filename) => {
        // Trim leading/trailing spaces from filename
        filename = filename.trim();
        // name.md is served as name.pdf; other files (e.g. report.pdf) under their own name
        const isMd = /\.md$/i.test(filename);
        const baseFilename = isMd ? filename.slice(0, -3) : filename;
        const pdfFilename = isMd ? baseFilename + '.pdf' : filename;

        // URL encode the filename to handle spaces and special characters
        const encodedFilename = encodeURIComponent(pdfFilename);

        // Check if running on localhost and redirect to dev server for PDFs
        let basePath;
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            basePath = 'https://dev.scge.mcw.edu/assistant';
        } else {
            basePath = contextPath;
        }

        // Use basePath for URL
        const url = `${basePath}/docs/${encodedFilename}`;

        // Display the filename without .md extension
        return `<a href="${url}" target="_blank">${baseFilename}</a>`;
    });
};

// Function to make "SOURCES_USED:" bold and format properly
// The answer ends with a SOURCES_USED line, shown as "Sources used". Sometimes the model also
// writes its own "Sources:" / "References:" line (or a list under it); drop that one so the
// sources are not listed twice.
const removeDuplicateSourceList = (text) => {
    if (!text || !/SOURCES_USED/.test(text)) {
        return text;
    }
    const sourcesUsedAt = text.search(/SOURCES_USED/);
    const body = text.substring(0, sourcesUsedAt)
        .replace(/(^|\n)[ \t]*(\*\*|__)?(Sources?|References?)(\*\*|__)?[ \t]*:(\*\*|__)?[^\n]*(\n[ \t]*([-*•]|\d+\.)[ \t]+[^\n]*)*/gi, '$1');
    return body.replace(/\n{3,}/g, '\n\n') + text.substring(sourcesUsedAt);
};

const boldSourcesUsed = (text) => {
    // Add line break before SOURCES_USED if it's not already on its own line
    // (sources are separated by "; " - commas elsewhere in the answer are left alone)
    return text.replace(/([^\n])\s*SOURCES_USED:\s*/g, '$1<strong class="sources-label">SOURCES USED:</strong> ')
               .replace(/SOURCES_USED:\s*/g, '<strong class="sources-label">SOURCES USED:</strong> ');
};

// Function to remove "CLINICAL TRIAL" prefix from sources (handles all AI format variations)
// Uses [\s_-]+ (one or more separators) so camelCase "clinicalTrials" in URLs is not affected
const cleanupClinicalTrialSources = (text) => {
    return text.replace(/CLINICAL[\s_-]+TRIAL[\s_:-]*/gi, '');
};

// Show typing indicator
const showTypingIndicator = () => {
    const transcript = document.querySelector('#transcript');

    // Create typing indicator HTML
    const indicatorHTML = `
        <div id="typingIndicator" class="typing-indicator active">
            <div class="typing-dots">
                <span>thinking</span>
                <div class="dot"></div>
                <div class="dot"></div>
                <div class="dot"></div>
            </div>
        </div>
    `;

    // Append it to transcript
    transcript.innerHTML += indicatorHTML;

    // Scroll to show the typing indicator
    transcript.scrollTop = transcript.scrollHeight;
};

// Hide typing indicator
const hideTypingIndicator = () => {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) {
        indicator.remove();
    }
};

// Streaming toggle - set to false to use the old non-streaming behavior
const USE_STREAMING = true;

// API Interactions - OpenAI Endpoints
const postQuestion = (question) => {
    // Show typing indicator
    showTypingIndicator();

    fetch(contextPath + "/chat-openai", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ question: question })
    })
        .then(res => res.json())
        .then(handleResponse)
        .catch(error => {
            console.error('Error:', error);
            hideTypingIndicator();
            addToTranscript("AI", "Sorry, there was an error processing your request with OpenAI.");
        });
};

// Streaming version - shows text as it arrives from OpenAI
const postQuestionStream = (question) => {
    showTypingIndicator();

    const transcript = document.querySelector('#transcript');

    fetch(contextPath + "/chat-openai/stream", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "text/event-stream"
        },
        body: JSON.stringify({ question: question })
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }

        hideTypingIndicator();

        // Create AI entry for streaming text
        const entryHolder = document.createElement('div');
        entryHolder.innerHTML = createTranscriptEntry("AI", "AI", "");
        const aiEntry = entryHolder.firstElementChild;
        const streamSpan = document.createElement('span');
        aiEntry.querySelector('.msg-body').appendChild(streamSpan);
        transcript.appendChild(aiEntry);

        // Bring the start of the answer to the top of the view. While the entry is still short the
        // browser can't scroll that far, so keep doing it as the text streams in, until the reader
        // scrolls on their own.
        let followAnswer = true;
        const stopFollowing = () => { followAnswer = false; };
        transcript.addEventListener('wheel', stopFollowing, { passive: true, once: true });
        transcript.addEventListener('touchmove', stopFollowing, { passive: true, once: true });
        const keepAnswerInView = () => {
            if (followAnswer) {
                transcript.scrollTop = aiEntry.offsetTop - transcript.offsetTop - 12;
            }
        };
        keepAnswerInView();

        // Setup streaming markdown parser
        const smdRenderer = smd.default_renderer(streamSpan);
        const smdParser = smd.parser(smdRenderer);

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let rawText = '';

        function processStream() {
            return reader.read().then(({ done, value }) => {
                if (done) return;

                buffer += decoder.decode(value, { stream: true });

                // Split on double newline (SSE event boundary)
                const parts = buffer.split('\n\n');
                buffer = parts.pop(); // Keep incomplete part in buffer

                for (const part of parts) {
                    if (!part.trim()) continue;

                    let eventName = 'message';
                    let dataLines = [];
                    const lines = part.split('\n');

                    for (const line of lines) {
                        if (line.startsWith('event:')) {
                            eventName = line.substring(6).trim();
                        } else if (line.startsWith('data:')) {
                            dataLines.push(line.substring(5));
                        }
                    }
                    // Join data lines with newlines (SSE spec: multi-line data)
                    const eventData = dataLines.join('\n');

                    if (eventName === 'metadata') {
                        // metadata received, no action needed during streaming
                    } else if (eventName === 'token') {
                        rawText += eventData;
                        // Strip [[, ]], and .md so smd doesn't misinterpret as link syntax
                        const cleanToken = eventData.replace(/\[\[/g, '').replace(/\.md\]\]/g, '').replace(/\]\]/g, '');
                        smd.parser_write(smdParser, cleanToken);
                        keepAnswerInView();
                    } else if (eventName === 'done') {
                        try { smd.parser_end(smdParser); } catch (e) { /* safe to ignore */ }
                        try {
                            const payload = JSON.parse(eventData);
                            // Same order as dev server: marked first, then links
                            let enhanced = marked.parse(removeDuplicateSourceList(payload.fullResponse));
                            enhanced = convertNCTToLinks(enhanced);
                            enhanced = convertMdToLinks(enhanced);
                            enhanced = boldSourcesUsed(enhanced);
                            enhanced = cleanupClinicalTrialSources(enhanced);
                            streamSpan.innerHTML = enhanced;
                            keepAnswerInView();
                        } catch (e) {
                            console.error('Error parsing done payload:', e);
                        }
                    } else if (eventName === 'error') {
                        streamSpan.textContent = 'Sorry, there was an error processing your request.';
                        console.error('Stream error:', eventData);
                    }
                }

                return processStream();
            });
        }

        return processStream();
    })
    .catch(error => {
        console.error('Streaming error:', error);
        hideTypingIndicator();
        addToTranscript("AI", "Sorry, there was an error processing your request with OpenAI.");
    });
};

// Event Handlers
const submitTypedText = (event) => {
    const typedTextInput = document.querySelector('#userInput');
    const typedText = typedTextInput.value.trim();

    if (typedText.length === 0) {
        return false;
    }

    addToTranscript("User", typedText);
    collapseDisclaimerOnFirstQuestion();
    if (USE_STREAMING) {
        postQuestionStream(typedText);
    } else {
        postQuestion(typedText);
    }
    typedTextInput.value = '';
    autoResizeInput(typedTextInput);
    return false;
};

const startOverChat = () => {
    if (confirm("Are you sure you want to start over? This will clear the AI's memory of our conversation.")) {
        // Disable button during request
        const startOverBtn = document.getElementById("startOverBtn");
        startOverBtn.disabled = true;
        const startOverLabel = startOverBtn.querySelector('.btn-label') || startOverBtn;
        startOverLabel.textContent = "Starting over...";

        fetch(contextPath + "/chat-openai/reset-memory", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            }
        })
            .then(res => res.json())
            .then(data => {
                if (data.status === "success") {
                    addToTranscript("SCGE", "Chat memory cleared - starting fresh conversation");
                } else {
                    addToTranscript("SCGE", "Error: " + data.message);
                }
            })
            .catch(error => {
                console.error('Error:', error);
                addToTranscript("SCGE", "Error clearing chat memory");
            })
            .finally(() => {
                // Re-enable button
                startOverBtn.disabled = false;
                startOverLabel.textContent = "Clear memory";
            });
    }
};

// Grow the message box with its content, up to the max-height set in CSS
const autoResizeInput = (textarea) => {
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
};

// Initialize UI Events
const initUIEvents = () => {
    // Submit button click
    const submitButton = document.querySelector('#typedTextSubmit');
    submitButton.addEventListener('click', submitTypedText);

    // Enter key in textarea
    const textarea = document.querySelector('#userInput');
    textarea.addEventListener('input', () => autoResizeInput(textarea));
    textarea.addEventListener('keydown', e => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submitTypedText(e);
        }
    });

    // File upload modal
    const modal = document.getElementById("uploadModal");
    const openModalBtn = document.getElementById("uploadFile");
    const closeModalSpan = document.getElementsByClassName("closeModalSpan")[0];
    if (openModalBtn) {
        openModalBtn.addEventListener('click', () => {
            modal.style.display = "block";
        });
    }
    if (closeModalSpan) {
        closeModalSpan.addEventListener('click', () => {
            modal.style.display = "none";
        });
    }

    // Close modals when clicking outside
    window.addEventListener('click', (event) => {
        if (event.target === modal) {
            modal.style.display = "none";
        }
    });

    // File upload handling
    const uploadForm = document.getElementById("uploadForm");
    uploadForm.addEventListener('submit', () => {
        const filename = uploadForm.elements[0].value;
        if (filename && filename.length > 0) {
            document.getElementById("loader").style.visibility = "visible";
        }
    });

    const hiddenUploadFrame = document.getElementById("hiddenUploadFrame");
    hiddenUploadFrame.addEventListener('load', () => {
        try {
            const response = hiddenUploadFrame.contentDocument.body.innerText;
            if (response) {
                const json = JSON.parse(response);
                const fileName = json.fileName;
                document.getElementById("loader").style.visibility = "hidden";
                modal.style.display = "none";
                addToTranscript("SCGE", `Uploaded file: ${fileName} (${json.fileSize} bytes) to OpenAI vector store`);
                uploadForm.reset();
            }
        } catch (e) {
            console.error('Error processing upload response:', e);
        }
    });

    // Welcome message
    addToTranscript("SCGE", "Welcome to the SCGE Platform AI Assistant! I can answer questions about gene therapy clinical trials, FDA and ICH guidance, IND templates and CTD sections, and SCGE regulatory documents such as pre-IND briefing books and FDA responses.");

    // Ask the question passed in the link, e.g. from the platform's "AI Mode" search button
    const initialQuestion = (document.getElementById('chatArea').dataset.initialQuestion || '').trim();
    if (initialQuestion) {
        textarea.value = initialQuestion;
        submitTypedText();
    }

    const startOverBtn = document.getElementById('startOverBtn');
    startOverBtn.addEventListener('click',startOverChat);
};

// Disclaimer toggle
// Close the disclaimer when the first question is asked, to give the conversation more room;
// it can still be opened again from its header
let disclaimerAutoCollapsed = false;
const collapseDisclaimerOnFirstQuestion = () => {
    if (disclaimerAutoCollapsed) {
        return;
    }
    disclaimerAutoCollapsed = true;
    const disclaimer = document.getElementById('disclaimer');
    if (disclaimer) {
        disclaimer.classList.add('collapsed');
    }
};

const initDisclaimer = () => {
    const disclaimer = document.getElementById('disclaimer');
    const disclaimerHeader = document.getElementById('disclaimerHeader');

    disclaimerHeader.addEventListener('click', () => {
        disclaimer.classList.toggle('collapsed');
    });
};

// Initialize everything when DOM is loaded
window.addEventListener('load', () => {
    initUIEvents();
    initDisclaimer();
});