---
description: README・AGENTS.md・CLAUDE.md を書く前に、依頼に入っているか、コードから分かることでないかを確かめる
condition: "."
scope: "tool:edit(**/README.md), tool:write(**/README.md), tool:edit(**/AGENTS.md), tool:write(**/AGENTS.md), tool:edit(**/CLAUDE.md), tool:write(**/CLAUDE.md)"
interruptMode: always
repeatMode: once
---
この文書の変更は、依頼に含まれていますか。書こうとしている文が、コード・設定を読めば分かる事実や、特定のコードの理由になっていませんか。どちらかに当たるなら書かずに、理由はコードのコメントへ、文書の案は報告へ回してください（kstack-kb-agents-md・kstack-kb-readme）。
