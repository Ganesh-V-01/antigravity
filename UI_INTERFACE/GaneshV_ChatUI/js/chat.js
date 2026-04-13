$(document).ready(function() {
    
    // --- State Variables ---
    let firstMessageSent = false;
    const aiResponses = [
        "That's a fantastic question! Let me break it down for you.",
        "Based on the currently available information, I can help you with that.",
        "Here is what I found regarding your query.",
        "I understand what you're asking. Here's a brief explanation.",
        "Could you provide a little more context? In the meantime, here's a general overview."
    ];

    // --- DOM Elements ---
    const $chatInput = $('#chatInput');
    const $sendBtn = $('#sendBtn');
    const $messagesContainer = $('#messagesContainer');
    const $welcomeScreen = $('#welcomeScreen');
    const $typingIndicator = $('#typingIndicator');
    const $chatDisplay = $('#chatDisplay');
    
    // Mobile Sidebar Elements
    const $sidebar = $('#sidebar');
    const $sidebarOverlay = $('#sidebarOverlay');
    const $mobileMenuBtn = $('#mobileMenuBtn');
    
    // Theme
    const $themeToggleBtn = $('#themeToggleBtn');
    const $html = $('html');

    // --- Theme Toggle Functionality ---
    $themeToggleBtn.on('click', function() {
        const currentTheme = $html.attr('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        $html.attr('data-theme', newTheme);
        
        // Change icon
        const $icon = $(this).find('i');
        if (newTheme === 'dark') {
            $icon.removeClass('fa-sun').addClass('fa-moon');
        } else {
            $icon.removeClass('fa-moon').addClass('fa-sun');
        }
    });

    // --- Mobile Sidebar Functionality ---
    function toggleSidebar() {
        $sidebar.toggleClass('active');
        $sidebarOverlay.toggleClass('active');
    }

    $mobileMenuBtn.on('click', toggleSidebar);
    $sidebarOverlay.on('click', toggleSidebar);

    // --- Auto-resize Textarea & Button Enable/Disable ---
    $chatInput.on('input', function() {
        // Auto-resize
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        
        // Button state
        const text = $(this).val().trim();
        if (text.length > 0) {
            $sendBtn.prop('disabled', false);
        } else {
            $sendBtn.prop('disabled', true);
        }
    });

    // --- Enter Key Handling ---
    $chatInput.on('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault(); // Prevent new line
            if ($(this).val().trim().length > 0) {
                sendMessage();
            }
        }
    });

    // --- Send Button Click ---
    $sendBtn.on('click', function() {
        sendMessage();
    });

    // --- Suggestion Cards Click ---
    $('.suggestion-card').on('click', function() {
        const prompt = $(this).data('prompt');
        $chatInput.val(prompt);
        // Trigger input event to update button state and resize
        $chatInput.trigger('input');
        // Optional: auto-send
        // sendMessage(); 
    });

    // --- Core Chat Logic ---
    function sendMessage() {
        const text = $chatInput.val().trim();
        if (text === '') return;

        // Hide welcome screen on first message
        if (!firstMessageSent) {
            $welcomeScreen.css('display', 'none');
            firstMessageSent = true;
        }

        // Add user message to UI
        addMessage(text, 'user');

        // Clear input and reset basic state
        $chatInput.val('');
        $chatInput.css('height', 'auto');
        $sendBtn.prop('disabled', true);

        // Simulate AI Processing
        showTypingIndicator();
        
        // Delay 1 to 2 seconds
        const delay = Math.floor(Math.random() * 1000) + 1000;
        
        setTimeout(() => {
            hideTypingIndicator();
            
            // Random mock response
            const randomResponse = aiResponses[Math.floor(Math.random() * aiResponses.length)];
            
            // Generate full response using typewriter effect
            addAiMessageTyping(randomResponse + " \n\n" + generateMockParagraph());
            
        }, delay);
    }

    // --- Time Formatting ---
    function getCurrentTime() {
        const now = new Date();
        let hours = now.getHours();
        let minutes = now.getMinutes();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12; // the hour '0' should be '12'
        minutes = minutes < 10 ? '0' + minutes : minutes;
        return hours + ':' + minutes + ' ' + ampm;
    }

    // --- Add Message to UI (Instant) ---
    function addMessage(text, sender) {
        const time = getCurrentTime();
        const isUser = sender === 'user';
        
        // Escape HTML for user input to prevent XSS
        const escapedText = isUser ? $('<div>').text(text).html() : text;
        const formattedText = escapedText.replace(/\n/g, '<br>');

        const avatarInitial = isUser ? 'GV' : '<i class="fa-solid fa-brain"></i>';
        const avatarClass = isUser ? 'user-avatar' : 'ai-avatar';
        const name = isUser ? 'Ganesh V' : 'CampusPe AI';
        
        const html = `
            <div class="message-wrapper ${isUser ? 'user-message' : 'ai-message'}">
                <div class="avatar ${avatarClass}">${avatarInitial}</div>
                <div class="message-content">
                    <div class="message-header">
                        <span class="sender-name">${name}</span>
                        <span class="message-time">${time}</span>
                    </div>
                    <div class="message-bubble">${formattedText}</div>
                </div>
            </div>
        `;

        $messagesContainer.append(html);
        scrollToBottom();
    }

    // --- Add AI Message with Typing Effect (Bonus) ---
    function addAiMessageTyping(text) {
        const time = getCurrentTime();
        
        const html = `
            <div class="message-wrapper ai-message">
                <div class="avatar ai-avatar"><i class="fa-solid fa-brain"></i></div>
                <div class="message-content">
                    <div class="message-header">
                        <span class="sender-name">CampusPe AI</span>
                        <span class="message-time">${time}</span>
                    </div>
                    <div class="message-bubble typing-target"></div>
                </div>
            </div>
        `;

        const $msgNode = $(html);
        $messagesContainer.append($msgNode);
        
        const $target = $msgNode.find('.typing-target');
        let i = 0;
        
        // Simple fast typewriter effect
        const speed = 15; 
        
        function typeWriter() {
            if (i < text.length) {
                // Handle basic newlines
                if (text.charAt(i) === '\n') {
                    $target.append('<br>');
                } else {
                    $target.append(text.charAt(i));
                }
                i++;
                scrollToBottom();
                setTimeout(typeWriter, speed);
            }
        }
        
        typeWriter();
    }

    // --- Utilities ---
    function showTypingIndicator() {
        $typingIndicator.removeClass('d-none');
        $messagesContainer.append($typingIndicator); // Move to bottom
        scrollToBottom();
    }

    function hideTypingIndicator() {
        $typingIndicator.addClass('d-none');
    }

    function scrollToBottom() {
        $chatDisplay.animate({
            scrollTop: $chatDisplay[0].scrollHeight
        }, 300);
    }
    
    function generateMockParagraph() {
        return "This is a demonstration of the auto-scrolling and UI rendering capabilities of our new application interface. We have successfully implemented a modern theme featuring CSS variables, grid layouts, and interactive flexbox alignment. Let me know if you would like me to assist you with more layout questions!";
    }

    // --- New Chat Button ---
    $('#newChatBtn').on('click', function() {
        $messagesContainer.empty();
        $welcomeScreen.css('display', 'flex');
        firstMessageSent = false;
        
        // If on mobile, close sidebar automatically
        if ($(window).width() <= 768) {
            toggleSidebar();
        }
    });
});
