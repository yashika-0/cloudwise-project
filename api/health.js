export default function handler(req, res) {
  res.status(200).json({
    status: "ok",
    problem: 2,
    commit: process.env.VERCEL_GIT_COMMIT_SHA || "local"
  });
}
