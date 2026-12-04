import os
from pathlib import Path
import subprocess
import tempfile
import unittest


SCRIPT = Path(__file__).with_name("deploy.sh")


class ScreenshotWorkflowTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.log = self.root / "commands.log"
        self.git = subprocess.check_output(["which", "git"], text=True).strip()
        self.run_git("init", "-q")
        self.run_git("config", "user.name", "Test")
        self.run_git("config", "user.email", "test@example.org")
        for name in ("image.png", "image.webp", "shot-index.json", "other.json"):
            self.write("doc/manual/de/_static/" + name, "original")
        self.write("doc/manual/de/_static/deleted.webp", "original")
        self.run_git("add", ".")
        self.run_git("commit", "-qm", "Initial")
        self.write("cv", """#!/bin/bash
echo "cv $*" >> "$TEST_LOG"
""")
        self.write("bin/grunt", """#!/bin/bash
echo "grunt $*" >> "$TEST_LOG"
if [ "${FAIL_GRUNT:-0}" = 1 ]; then exit 1; fi
if [ "${CHANGE_ARTIFACTS:-0}" = 1 ]; then
  for file in image.png image.webp shot-index.json other.json; do
    echo changed > "doc/manual/de/_static/$file"
  done
  echo new > doc/manual/de/_static/new.webp
  rm -f doc/manual/de/_static/deleted.webp
fi
""")
        self.write("bin/git", """#!/bin/bash
if [ "$1" = push ] || [ "$1" = remote ]; then
  echo "git $*" >> "$TEST_LOG"
else
  exec "$REAL_GIT" "$@"
fi
""")
        for name in ("cv", "bin/grunt", "bin/git"):
            (self.root / name).chmod(0o755)
        self.env = {
            **os.environ,
            "PATH": f"{self.bin}:{os.environ['PATH']}",
            "REAL_GIT": self.git,
            "TEST_LOG": str(self.log),
            "GITHUB_EVENT_NAME": "push",
            "GITHUB_REF": "refs/heads/develop",
            "GITHUB_REPOSITORY": "CometVisu/CometVisu",
            "COMMIT_AUTHOR_NAME": "CI",
            "COMMIT_AUTHOR_EMAIL": "ci@example.org",
        }

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)

    def run_git(self, *args):
        return subprocess.check_output([self.git, *args], cwd=self.root, text=True)

    def run_script(self, **env):
        return subprocess.run(
            ["bash", str(SCRIPT)], cwd=self.root, env={**self.env, **env},
            text=True, capture_output=True,
        )

    def test_commits_only_screenshots_and_indexes(self):
        self.write("unrelated.txt", "staged")
        self.run_git("add", "unrelated.txt")
        result = self.run_script(CHANGE_ARTIFACTS="1")
        self.assertEqual(result.returncode, 0, result.stderr)
        changed = self.run_git("show", "--format=", "--name-only", "HEAD").splitlines()
        self.assertEqual(set(changed), {
            "doc/manual/de/_static/image.png",
            "doc/manual/de/_static/image.webp",
            "doc/manual/de/_static/new.webp",
            "doc/manual/de/_static/deleted.webp",
            "doc/manual/de/_static/shot-index.json",
        })
        self.assertIn("unrelated.txt", self.run_git("diff", "--cached", "--name-only"))
        commands = self.log.read_text()
        self.assertIn("cv doc --doc-type manual -f -l de", commands)
        self.assertIn("cv doc --doc-type manual -f -l en", commands)
        self.assertIn("grunt screenshots-pw --subDir=manual --target=source", commands)
        self.assertIn("grunt screenshots-pw --source=doc/manual/_screenshots/ --target=source", commands)
        self.assertIn("git push origin HEAD:develop", commands)
        self.assertNotIn("gh-pages", commands)

    def test_no_changes_and_ci_test_do_not_push(self):
        for ref, changes in (("develop", "0"), ("ci-test", "1")):
            with self.subTest(ref=ref):
                result = self.run_script(
                    GITHUB_REF=f"refs/heads/{ref}", CHANGE_ARTIFACTS=changes,
                )
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertNotIn("git push", self.log.read_text())
                self.assertEqual(self.run_git("rev-list", "--count", "HEAD").strip(), "1")

    def test_generation_failure_does_not_commit_or_push(self):
        result = self.run_script(FAIL_GRUNT="1")
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("git push", self.log.read_text())
        self.assertEqual(self.run_git("rev-list", "--count", "HEAD").strip(), "1")

    def test_unsupported_event_or_repository_is_skipped(self):
        for env in (
            {"GITHUB_EVENT_NAME": "pull_request"},
            {"GITHUB_REF": "refs/heads/feature"},
            {"GITHUB_REPOSITORY": "someone/fork"},
        ):
            with self.subTest(env=env):
                self.assertEqual(self.run_script(**env).returncode, 0)
                self.assertFalse(self.log.exists())


if __name__ == "__main__":
    unittest.main()
