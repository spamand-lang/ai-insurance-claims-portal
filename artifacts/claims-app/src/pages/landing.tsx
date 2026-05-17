import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();

  const handleLogin = (role: "AGENT" | "ADJUSTER") => {
    localStorage.setItem("claimsRole", role);
    navigate(role === "AGENT" ? "/agent" : "/adjuster");
  };

  return (
    <div className="min-h-screen bg-[#0C0C0D] flex flex-col">
      <header className="flex items-center justify-between px-8 h-14 border-b border-white/8">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-sm bg-[#F55D2C] flex items-center justify-center">
            <span className="text-[10px] font-bold text-white">N</span>
          </div>
          <span className="text-[13px] font-semibold text-white tracking-tight">Nexus Claims</span>
          <span className="ml-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/10 text-white/50 uppercase tracking-wider">Beta</span>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-10">
            <h1 className="text-2xl font-semibold text-white tracking-tight mb-2">
              Claims Portal
            </h1>
            <p className="text-[13px] text-white/45 leading-relaxed">
              AI-powered decision support for insurance claims processing.
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => handleLogin("AGENT")}
              className="w-full flex items-center justify-between px-4 py-3 bg-white/6 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-sm transition-all group"
            >
              <div className="text-left">
                <div className="text-[13px] font-medium text-white">Claims Agent</div>
                <div className="text-[11px] text-white/40 mt-0.5">Upload images, run AI assessment</div>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-white/30 group-hover:text-white/60 group-hover:translate-x-0.5 transition-all" />
            </button>

            <button
              onClick={() => handleLogin("ADJUSTER")}
              className="w-full flex items-center justify-between px-4 py-3 bg-white/6 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-sm transition-all group"
            >
              <div className="text-left">
                <div className="text-[13px] font-medium text-white">Senior Adjuster</div>
                <div className="text-[11px] text-white/40 mt-0.5">Review escalations, approve claims</div>
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-white/30 group-hover:text-white/60 group-hover:translate-x-0.5 transition-all" />
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-white/8">
            <p className="text-[11px] text-white/25 text-center">
              Nexus Claims · AI-assisted triage · Prototype
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
