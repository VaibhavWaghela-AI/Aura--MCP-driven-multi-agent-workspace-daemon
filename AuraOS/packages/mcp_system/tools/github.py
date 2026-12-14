"""
AuraOS — MCP System Tools: GitHub & Git Integration
"""

import subprocess
import os
from github import Github
from github.GithubException import GithubException

def _get_github():
    pat = os.getenv("GITHUB_PAT")
    if not pat or pat == "ghp_your_personal_access_token_here":
        return None
    return Github(pat)


def _run_git(command_list: list, cwd: str) -> dict:
    try:
        result = subprocess.run(
            ["git"] + command_list,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=60
        )
        return {
            "success": result.returncode == 0,
            "stdout": result.stdout.strip(),
            "stderr": result.stderr.strip(),
            "exit_code": result.returncode
        }
    except Exception as e:
        return {"success": False, "error": str(e), "exit_code": -1}

def git_clone(repo_url: str, dest_dir: str) -> dict:
    """Clone a git repository to a specific directory."""
    if not os.path.exists(dest_dir):
        os.makedirs(dest_dir, exist_ok=True)
    return _run_git(["clone", repo_url, "."], cwd=dest_dir)

def git_status(repo_dir: str) -> dict:
    """Check the git status of a directory."""
    if not os.path.exists(os.path.join(repo_dir, ".git")):
         return {"success": False, "error": "Not a git repository", "exit_code": -1}
    return _run_git(["status"], cwd=repo_dir)

def git_add_commit(repo_dir: str, commit_message: str) -> dict:
    """Stage all changes and commit with the provided message."""
    if not os.path.exists(os.path.join(repo_dir, ".git")):
         return {"success": False, "error": "Not a git repository", "exit_code": -1}
    add_res = _run_git(["add", "."], cwd=repo_dir)
    if not add_res["success"]:
        return {"success": False, "error": f"git add failed: {add_res.get('stderr')}", "exit_code": -1}
    
    commit_res = _run_git(["commit", "-m", commit_message], cwd=repo_dir)
    return commit_res

def git_push(repo_dir: str) -> dict:
    """Push committed changes to the remote repository."""
    if not os.path.exists(os.path.join(repo_dir, ".git")):
         return {"success": False, "error": "Not a git repository", "exit_code": -1}
    return _run_git(["push"], cwd=repo_dir)

def git_pull(repo_dir: str) -> dict:
    """Pull latest changes from the remote repository."""
    if not os.path.exists(os.path.join(repo_dir, ".git")):
         return {"success": False, "error": "Not a git repository", "exit_code": -1}
    return _run_git(["pull"], cwd=repo_dir)

def github_create_repo(repo_name: str, private: bool = False, description: str = "") -> dict:
    """Create a new GitHub repository natively via API."""
    gh = _get_github()
    if not gh:
        return {"success": False, "error": "GITHUB_PAT is missing or invalid in .env", "exit_code": -1}
    try:
        user = gh.get_user()
        repo = user.create_repo(name=repo_name, private=private, description=description)
        return {"success": True, "stdout": f"Created repository: {repo.html_url}", "repo_url": repo.html_url, "exit_code": 0}
    except Exception as e:
        return {"success": False, "error": str(e), "exit_code": -1}

def github_delete_repo(repo_name: str) -> dict:
    """Delete a GitHub repository (Format: owner/repo)."""
    gh = _get_github()
    if not gh: return {"success": False, "error": "GITHUB_PAT is missing in .env"}
    try:
        repo = gh.get_repo(repo_name)
        repo.delete()
        return {"success": True, "stdout": f"Deleted repository {repo_name}"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def github_fork_repo(repo_name: str) -> dict:
    """Fork a GitHub repository (Format: owner/repo)."""
    gh = _get_github()
    if not gh: return {"success": False, "error": "GITHUB_PAT is missing in .env"}
    try:
        user = gh.get_user()
        repo = gh.get_repo(repo_name)
        forked = user.create_fork(repo)
        return {"success": True, "stdout": f"Forked repository: {forked.html_url}"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def github_open_pr(repo_name: str, title: str, body: str, head: str, base: str = "main") -> dict:
    """Open a Pull Request."""
    gh = _get_github()
    if not gh: return {"success": False, "error": "GITHUB_PAT is missing"}
    try:
        repo = gh.get_repo(repo_name)
        pr = repo.create_pull(title=title, body=body, head=head, base=base)
        return {"success": True, "stdout": f"Opened PR #{pr.number}: {pr.html_url}"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def github_merge_pr(repo_name: str, pr_number: int, commit_message: str = "") -> dict:
    """Merge a Pull Request."""
    gh = _get_github()
    if not gh: return {"success": False, "error": "GITHUB_PAT is missing"}
    try:
        repo = gh.get_repo(repo_name)
        pr = repo.get_pull(pr_number)
        res = pr.merge(commit_message=commit_message)
        return {"success": res.merged, "stdout": res.message}
    except Exception as e:
        return {"success": False, "error": str(e)}

def github_create_issue(repo_name: str, title: str, body: str) -> dict:
    """Create an Issue."""
    gh = _get_github()
    if not gh: return {"success": False, "error": "GITHUB_PAT is missing"}
    try:
        repo = gh.get_repo(repo_name)
        issue = repo.create_issue(title=title, body=body)
        return {"success": True, "stdout": f"Created Issue #{issue.number}: {issue.html_url}"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def github_trigger_workflow(repo_name: str, workflow_id: str, ref: str = "main") -> dict:
    """Trigger a GitHub Action Workflow."""
    gh = _get_github()
    if not gh: return {"success": False, "error": "GITHUB_PAT is missing"}
    try:
        repo = gh.get_repo(repo_name)
        wf = repo.get_workflow(workflow_id)
        if wf.create_dispatch(ref):
            return {"success": True, "stdout": f"Triggered workflow '{workflow_id}' on branch '{ref}'"}
        return {"success": False, "error": "Dispatch failed"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def github_get_dashboard_data() -> dict:
    """Internal tool: Fetch real data for the React dashboard."""
    gh = _get_github()
    if not gh:
        return {"success": False, "error": "GITHUB_PAT is missing"}
    try:
        user = gh.get_user()
        
        # Profile
        profile = {
            "name": user.name or user.login,
            "handle": f"@{user.login}",
            "bio": user.bio or "Building the future with AI",
            "avatarUrl": user.avatar_url,
            "repos": user.public_repos + (user.total_private_repos or 0),
            "followers": user.followers
        }
        
        # Recent Repos
        repos = list(user.get_repos(sort="updated", direction="desc")[:3])
        recent_repos = [
            {"name": r.name, "full_name": r.full_name, "stars": r.stargazers_count, "language": r.language}
            for r in repos
        ]
        
        # Operations (Mocking for now to avoid extensive event parsing)
        operations = [
            {
                "id": 1,
                "status": "success",
                "title": "GitHub Connected",
                "time": "Just now",
                "desc": "AuraOS successfully authenticated via MCP",
                "badges": ["auth: active", "api: online"]
            }
        ]
        
        # We'll use random heatmap for UI aesthetics for now
        import random
        heatmap = [random.choice([0,0,0,1,1,2,3,4]) for _ in range(7*14)]

        return {
            "success": True,
            "profile": profile,
            "recent_repos": recent_repos,
            "operations": operations,
            "heatmap": heatmap
        }
    except Exception as e:
        return {"success": False, "error": str(e)}
