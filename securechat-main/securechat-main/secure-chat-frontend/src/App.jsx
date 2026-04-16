import { useState, useEffect } from "react";
import { ethers } from "ethers";

const API_URL = "http://localhost:4000";

function App() {
  // "pages": landing | login | prefs | chat
  const [currentPage, setCurrentPage] = useState("landing");

  // auth
  const [address, setAddress] = useState(null);
  const [token, setToken] = useState(null);

  // prefs
  const [allowPersonal, setAllowPersonal] = useState(false);
  const [allowAnonymous, setAllowAnonymous] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  // chat state
  const [chatTab, setChatTab] = useState("personal"); // "personal" | "community"
  const [input, setInput] = useState("");
  const [personalMessages, setPersonalMessages] = useState([]);
  const [communityMessages, setCommunityMessages] = useState([]);
  const [communityHandle, setCommunityHandle] = useState("");
  const [postAsAnon, setPostAsAnon] = useState(false);

  const [status, setStatus] = useState("");

  // load saved token/address on refresh
  useEffect(() => {
    const savedToken = localStorage.getItem("securechat_token");
    const savedAddress = localStorage.getItem("securechat_address");
    if (savedToken) setToken(savedToken);
    if (savedAddress) setAddress(savedAddress);
  }, []);

  // ---------- AUTH ----------

  async function loginWithWallet() {
    try {
      if (!window.ethereum) {
        alert("Please install MetaMask");
        return;
      }

      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const addr = await signer.getAddress();
      setAddress(addr);

      // 1. get nonce
      const nonceRes = await fetch(`${API_URL}/auth/nonce?address=${addr}`);
      const { nonce } = await nonceRes.json();

      // 2. sign nonce
      const signature = await signer.signMessage(nonce);

      // 3. verify -> get token
      const verifyRes = await fetch(`${API_URL}/auth/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: addr, signature }),
      });

      const data = await verifyRes.json();
      if (!verifyRes.ok || !data.token) {
        console.error("verify error:", data);
        alert("Login failed");
        return;
      }

      setToken(data.token);
      localStorage.setItem("securechat_token", data.token);
      localStorage.setItem("securechat_address", addr);
      setStatus("Logged in");

      // go to preferences page
      setCurrentPage("prefs");
    } catch (err) {
      console.error(err);
      setStatus("Login error");
    }
  }

  // ---------- PREFS ----------

  async function loadPrefs() {
    if (!token) {
      alert("Please login first");
      return;
    }
    try {
      const res = await fetch(`${API_URL}/prefs`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("prefs error:", data);
        return;
      }
      setAllowPersonal(data.allowPersonal);
      setAllowAnonymous(data.allowAnonymous);
      setPrefsLoaded(true);
      setStatus("Preferences loaded");
    } catch (err) {
      console.error(err);
      setStatus("Failed to load prefs");
    }
  }

  async function savePrefs(nextPage) {
    if (!token) {
      alert("Please login first");
      return;
    }
    try {
      const res = await fetch(`${API_URL}/prefs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          allowPersonal,
          allowAnonymous,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("save prefs error:", data);
        alert("Failed to save prefs");
        return;
      }
      setStatus("Preferences updated onchain");
      if (nextPage) setCurrentPage(nextPage);
    } catch (err) {
      console.error(err);
      setStatus("Failed to save prefs");
    }
  }

  // ---------- COMMUNITY POSTS (with IPFS upload) ----------

  async function loadCommunityPosts() {
    if (!token) {
      alert("Please login first");
      return;
    }
    try {
      const res = await fetch(`${API_URL}/posts`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("posts error:", data);
        alert("Failed to load posts");
        return;
      }
      // convert onchain posts into local chat messages
      const msgs = (data.posts || []).map((p) => ({
        id: p.id,
        role: "community",
        content: `CID: ${p.ipfsCid}`,
        meta: {
          handle: p.handle || "Anonymous",
          anon: p.isAnon,
        },
      }));
      setCommunityMessages(msgs);
      setStatus("Posts loaded");
    } catch (err) {
      console.error(err);
      setStatus("Failed to load posts");
    }
  }

  async function createCommunityPost() {
    if (!token) {
      alert("Please login first");
      return;
    }
    if (!input.trim()) {
      alert("Write something first");
      return;
    }

    try {
      const handleToUse = postAsAnon ? "" : communityHandle || "";

      // 1) Upload to IPFS first (no encryption yet)
      const uploadRes = await fetch(`${API_URL}/ipfs/upload`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          content: {
            message: input,
            handle: handleToUse || "Anonymous",
            createdAt: Date.now(),
            from: address,
            anon: postAsAnon,
          },
        }),
      });

      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        console.error("ipfs upload error:", uploadData);
        alert("Failed to upload to IPFS");
        return;
      }

      const cid = uploadData.cid;

      // 2) Now create onchain post with real CID
      const res = await fetch(`${API_URL}/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cid,
          handle: handleToUse,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        console.error("create post error:", data);
        alert("Failed to create post");
        return;
      }

      // add to local UI
      const newMsg = {
        id: Date.now(),
        role: "community",
        content: `CID: ${cid}`,
        meta: {
          handle: handleToUse || "Anonymous",
          anon: postAsAnon,
        },
      };
      setCommunityMessages((prev) => [...prev, newMsg]);
      setInput("");
      setStatus("Post created onchain");
    } catch (err) {
      console.error(err);
      setStatus("Failed to create post");
    }
  }

  // ---------- PERSONAL CHAT (fake bot for now) ----------

  async function sendPersonalMessage() {
    if (!input.trim()) return;

    const userMsg = { role: "user", content: input };
    const botMsg = {
      role: "bot",
      content:
        "✨ (Demo) This is where your emotional AI reply will appear. For now, it's a placeholder.",
    };

    setPersonalMessages((prev) => [...prev, userMsg, botMsg]);
    setInput("");
  }

  // ---------- RENDER HELPERS ----------

  function renderMessages(list) {
    return (
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {list.map((m, i) => (
          <div
            key={m.id || i}
            className={
              m.role === "user" ? "flex justify-end" : "flex justify-start"
            }
          >
            <div className="max-w-md rounded-lg px-3 py-2 bg-[#1f2933]">
              {m.role === "community" && (
                <div className="text-xs text-gray-300 mb-1">
                  {m.meta?.handle || "Anonymous"}{" "}
                  {m.meta?.anon ? "(Anon)" : ""}
                </div>
              )}
              <div className="text-sm text-white">{m.content}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ---------- PAGES ----------

  if (currentPage === "landing") {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-black text-white">
        <h1 className="text-4xl font-bold mb-4">SecureChat</h1>
        <p className="mb-6 text-gray-300">
          Private emotional chat + anonymous community, powered by Web3.
        </p>
        <button
          onClick={() => setCurrentPage("login")}
          className="px-6 py-3 rounded-lg border border-gray-500"
        >
          Get Started
        </button>
      </div>
    );
  }

  if (currentPage === "login") {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-gray-900 text-white">
        <h1 className="text-3xl font-semibold mb-4">Connect your wallet</h1>
        <button
          onClick={loginWithWallet}
          className="px-6 py-3 rounded-lg border border-gray-500"
        >
          {address
            ? `Connected: ${address.slice(0, 6)}...${address.slice(-4)}`
            : "Connect Wallet & Sign In"}
        </button>
        <p className="mt-4 text-sm text-gray-400">Status: {status}</p>
      </div>
    );
  }

  if (currentPage === "prefs") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-950 text-white">
        <h1 className="text-3xl font-semibold mb-6">
          Choose how you want to use SecureChat
        </h1>

        <button
          onClick={loadPrefs}
          className="mb-4 px-4 py-2 rounded-lg border border-gray-500 text-sm"
        >
          Load Preferences from chain
        </button>

        <div className="space-y-4 mb-8">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={allowPersonal}
              onChange={(e) => setAllowPersonal(e.target.checked)}
            />
            <span>Personal emotional chat</span>
          </label>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={allowAnonymous}
              onChange={(e) => setAllowAnonymous(e.target.checked)}
            />
            <span>Community chat (with option to post anonymously)</span>
          </label>
        </div>

        <div className="flex gap-4">
          <button
            onClick={() => savePrefs(null)}
            className="px-6 py-3 rounded-lg border border-gray-500"
          >
            Save preferences
          </button>
          <button
            onClick={() => savePrefs("chat")}
            className="px-6 py-3 rounded-lg border border-blue-500"
          >
            Save & Continue to Chat
          </button>
        </div>

        <p className="mt-4 text-sm text-gray-400">Status: {status}</p>
      </div>
    );
  }

  // ---------- CHAT PAGE ----------

  return (
    <div className="h-screen flex flex-col bg-[#050509] text-white">
      {/* top bar */}
      <div className="flex items-center gap-4 p-4 border-b border-gray-800">
        <h1 className="text-xl font-semibold flex-1">SecureChat</h1>
        <span className="text-xs text-gray-400">
          {address
            ? `Connected: ${address.slice(0, 6)}...${address.slice(-4)}`
            : "Not connected"}
        </span>
      </div>

      {/* tabs */}
      <div className="flex gap-4 p-3 border-b border-gray-800 text-sm">
        <button
          onClick={() => setChatTab("personal")}
          className={
            chatTab === "personal"
              ? "font-semibold border-b-2 border-white pb-1"
              : "text-gray-400 pb-1"
          }
        >
          Personal Chat
        </button>
        <button
          onClick={() => {
            setChatTab("community");
            loadCommunityPosts();
          }}
          className={
            chatTab === "community"
              ? "font-semibold border-b-2 border-white pb-1"
              : "text-gray-400 pb-1"
          }
        >
          Community Chat
        </button>

        {chatTab === "community" && (
          <label className="ml-auto flex items-center gap-2 text-xs text-gray-300">
            <span>Post as anonymous</span>
            <input
              type="checkbox"
              checked={postAsAnon}
              onChange={(e) => setPostAsAnon(e.target.checked)}
            />
          </label>
        )}
      </div>

      {/* messages */}
      {chatTab === "personal"
        ? renderMessages(personalMessages)
        : renderMessages(communityMessages)}

      {/* bottom input */}
      <div className="p-4 border-t border-gray-800 flex flex-col gap-2">
        {chatTab === "community" && (
          <input
            className="rounded-lg bg-gray-900 px-3 py-2 text-xs outline-none"
            placeholder="Handle (optional, ignored if anonymous)"
            value={communityHandle}
            onChange={(e) => setCommunityHandle(e.target.value)}
          />
        )}

        <div className="flex gap-2">
          <input
            className="flex-1 rounded-lg bg-gray-900 px-3 py-2 text-sm outline-none"
            placeholder={
              chatTab === "personal"
                ? "Share what you're feeling..."
                : "Write something to the community..."
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            onClick={() =>
              chatTab === "personal"
                ? sendPersonalMessage()
                : createCommunityPost()
            }
            className="px-4 py-2 rounded-lg border border-gray-500 text-sm"
          >
            Send
          </button>
        </div>

        <p className="text-xs text-gray-500">Status: {status}</p>
      </div>
    </div>
  );
}

export default App;

