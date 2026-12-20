# ScenarioLib.psm1
# シナリオデータ形式の共通パーサ＋グラフ検証（読み取り専用）
# 形式仕様は ../シナリオゲーム制作ルール.md の「4. シナリオデータ形式仕様」を参照。

function Get-ScenarioModel {
    <#
    .SYNOPSIS
      scenarios/*.md を解析し、ノードグラフモデルと形式エラー一覧を返す。
    .OUTPUTS
      @{ ScenDir; Files; Nodes(Hashtable); Fail(List); Warn(List); Stats(Hashtable) }
    #>
    param(
        [Parameter(Mandatory = $true)][string]$ProjectPath
    )

    $scenDir = Join-Path $ProjectPath 'scenarios'
    if (-not (Test-Path $scenDir)) {
        throw ("scenarios フォルダが見つかりません: {0}" -f $scenDir)
    }

    $fail = New-Object System.Collections.Generic.List[string]
    $warn = New-Object System.Collections.Generic.List[string]
    $nodes = @{}
    $files = @(Get-ChildItem $scenDir -Filter '*.md' | Sort-Object Name)
    if ($files.Count -eq 0) {
        throw ("scenarios フォルダに .md ファイルがありません: {0}" -f $scenDir)
    }

    foreach ($file in $files) {
        $lines = [IO.File]::ReadAllLines($file.FullName, [Text.Encoding]::UTF8)
        $cur = $null      # 現在のノード
        $mode = 'none'    # none / body / choices / ending
        $lineNo = 0

        foreach ($raw in $lines) {
            $lineNo++
            $line = $raw.TrimEnd()
            if ([string]::IsNullOrWhiteSpace($line)) { continue }

            # [1] ノード見出し
            if ($line -match '^#\s*ノード\s*:\s*([A-Za-z0-9_]+)(.*)$') {
                $id = $Matches[1]
                $rest = $Matches[2]
                if ($null -ne $cur -and $cur.Messages.Count -eq 0 -and $cur.Choices.Count -eq 0 -and -not $cur.Next -and $cur.Tags.Count -eq 0) {
                    $fail.Add(("空ノード「{0}」({1}:{2}行目)" -f $cur.Id, $file.Name, $lineNo))
                }
                if ($nodes.ContainsKey($id)) {
                    $fail.Add(("ノードID重複「{0}」({1})" -f $id, $file.Name))
                    $cur = $nodes[$id]
                } else {
                    $tags = New-Object System.Collections.Generic.List[string]
                    foreach ($t in @('BAD', 'CLEAR', 'TRUE')) {
                        if ($rest -match ('【' + $t + '】')) { $tags.Add($t) }
                    }
                    $cur = @{
                        Id           = $id
                        Tags         = $tags
                        Messages     = New-Object System.Collections.Generic.List[object]
                        Choices      = New-Object System.Collections.Generic.List[object]
                        Effects      = New-Object System.Collections.Generic.List[object]
                        Minigame     = @{}
                        Next         = $null
                        EndingFields = @{}
                        File         = $file.Name
                    }
                    $nodes[$id] = $cur
                }
                $mode = 'body'
                continue
            }

            if ($null -eq $cur) {
                $fail.Add(("ノード見出しより前に本文があります ({0}:{1}行目)" -f $file.Name, $lineNo))
                continue
            }

            # [1.5] 演出指示行（◆種類: 内容）※開発向け注釈・プレイヤーには非表示
            if ($line.StartsWith('◆')) {
                $idxD = $line.IndexOf(':')
                $idxDFw = $line.IndexOf('：')
                if ($idxD -lt 0 -or ($idxDFw -ge 0 -and $idxDFw -lt $idxD)) { $idxD = $idxDFw }
                if ($idxD -gt 0) {
                    $dType = $line.Substring(1, $idxD - 1).Trim()
                    $dVal = $line.Substring($idxD + 1).Trim()
                    if ([string]::IsNullOrEmpty($dType) -or [string]::IsNullOrEmpty($dVal)) {
                        $fail.Add(("演出指示行の形式が不正「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
                    } else {
                        $cur.Effects.Add(@{ Type = $dType; Value = $dVal })
                    }
                    continue
                }
                $fail.Add(("解釈できない演出指示行「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
                continue
            }

            # [1.7] ミニゲームブロック開始
            if ($line -match '^【ミニゲーム】\s*$') {
                $mode = 'minigame'
                continue
            }

            # [1.8] ミニゲームフィールド（方式／目標／制限秒／成功／失敗）
            if ($mode -eq 'minigame') {
                if ($line -match '^-\s*方式\s*:\s*(.+)$') { $cur.Minigame['方式'] = $Matches[1].Trim(); continue }
                if ($line -match '^-\s*目標\s*:\s*(.+)$') { $cur.Minigame['目標'] = $Matches[1].Trim(); continue }
                if ($line -match '^-\s*制限秒\s*:\s*(.+)$') { $cur.Minigame['制限秒'] = $Matches[1].Trim(); continue }
                if ($line -match '^-\s*(成功|失敗)\s*->\s*([A-Za-z0-9_]+)\s*$') { $cur.Minigame[$Matches[1]] = $Matches[2]; continue }
                $fail.Add(("ミニゲームブロック内の不正行「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
                continue
            }

            # [2] エンディング情報ブロック開始
            if ($line -match '^【エンディング】\s*$') {
                if ($cur.Tags.Count -eq 0) {
                    $fail.Add(("タグなしノードに【エンディング】ブロック「{0}」({1})" -f $cur.Id, $file.Name))
                }
                $mode = 'ending'
                continue
            }

            # [3] 選択肢ブロック開始
            if ($line -match '^選択肢\s*:\s*$') {
                if ($mode -eq 'ending') { $fail.Add(("エンディング内に選択肢「{0}」({1})" -f $cur.Id, $file.Name)) }
                $mode = 'choices'
                continue
            }

            # [4] エンディング情報フィールド
            if ($mode -eq 'ending') {
                if ($line -match '^-\s*(種別|称号|危険度|シェア文)\s*:\s*(.+)$') {
                    $cur.EndingFields[$Matches[1]] = $Matches[2].Trim()
                    continue
                }
                $fail.Add(("エンディングブロック内の不正行「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
                continue
            }

            # [5] 選択肢項目
            if ($line -match '^-\s*(.+?)\s*->\s*([A-Za-z0-9_]+)\s*$') {
                if ($mode -ne 'choices') {
                    $fail.Add(("「選択肢:」なしの選択肢行「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
                } else {
                    $cur.Choices.Add(@{ Label = $Matches[1].Trim(); Target = $Matches[2]; Line = $lineNo })
                }
                continue
            }

            # [6] 自動遷移
            if ($line -match '^->\s*([A-Za-z0-9_]+)\s*$') {
                if ($mode -eq 'choices') { $fail.Add(("選択肢ブロック内の自動遷移「{0}」({1})" -f $cur.Id, $file.Name)) }
                elseif ($cur.Tags.Count -gt 0) { $fail.Add(("エンディングに遷移が存在「{0}」({1})" -f $cur.Id, $file.Name)) }
                elseif ($null -ne $cur.Next) { $fail.Add(("自動遷移が複数「{0}」({1})" -f $cur.Id, $file.Name)) }
                else { $cur.Next = $Matches[1] }
                continue
            }

            # [7] メッセージ行
            $idx = $line.IndexOf(':')
            $idxFw = $line.IndexOf('：')
            if ($idx -lt 0 -or ($idxFw -ge 0 -and $idxFw -lt $idx)) { $idx = $idxFw }
            if ($idx -gt 0) {
                $speaker = $line.Substring(0, $idx).Trim()
                $text = $line.Substring($idx + 1).Trim()
                if ([string]::IsNullOrEmpty($speaker) -or [string]::IsNullOrEmpty($text)) {
                    $fail.Add(("話者または本文が空「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
                } else {
                    $cur.Messages.Add(@{ Speaker = $speaker; Text = $text })
                }
                continue
            }

            $fail.Add(("解釈できない行「{0}」({1}:{2}行目)" -f $line, $file.Name, $lineNo))
        }

        if ($null -ne $cur -and $cur.Messages.Count -eq 0 -and $cur.Choices.Count -eq 0 -and -not $cur.Next -and $cur.Tags.Count -eq 0) {
            $fail.Add(("空ノード「{0}」({1})" -f $cur.Id, $file.Name))
        }
    }

    # ---- メッセージ文字数実測（UTF-8明示読み込み済みテキストから） ----
    $totalChars = 0
    $msgCount = 0
    foreach ($n in $nodes.Values) {
        foreach ($m in $n.Messages) {
            $totalChars += $m.Text.Length
            $msgCount++
            if ($m.Text.Length -gt 45) {
                $warn.Add(("長文メッセージ(45字超・{1}字): 「{0}」 {2}" -f $n.Id, $m.Text.Length, $m.Text))
            }
        }
    }

    $stats = @{
        TotalFiles     = $files.Count
        TotalNodes     = $nodes.Count
        TotalMsgChars  = $totalChars
        TotalMessages  = $msgCount
        Endings        = @($nodes.Values | Where-Object { $_.Tags.Count -gt 0 }).Count
        BadEndings     = @($nodes.Values | Where-Object { $_.Tags -contains 'BAD' }).Count
        ClearEndings   = @($nodes.Values | Where-Object { $_.Tags -contains 'CLEAR' }).Count
        TrueEndings    = @($nodes.Values | Where-Object { $_.Tags -contains 'TRUE' }).Count
    }

    return @{
        ScenDir = $scenDir
        Files   = $files
        Nodes   = $nodes
        Fail    = $fail
        Warn    = $warn
        Stats   = $stats
    }
}

function Test-ScenarioGraph {
    <#
    .SYNOPSIS
      ノードグラフの整合（start存在・リンク整合・到達性・終端・ED必須項目）を検証し、
      Fail/Warn のListと経路統計を返す。
    #>
    param(
        [Parameter(Mandatory = $true)]$Model,
        [int]$MinClearTaps = 10,
        [int]$MaxClearTaps = 80,
        [int]$MaxInstantDeathTaps = 8
    )

    $fail = $Model.Fail
    $warn = $Model.Warn
    $nodes = $Model.Nodes

    # startノード存在
    if (-not $nodes.ContainsKey('start')) {
        $fail.Add("開始ノード「start」が存在しない")
    }

    function Get-OutTargets($n) {
        $t = @()
        foreach ($c in $n.Choices) { $t += $c.Target }
        if ($n.Next) { $t += $n.Next }
        if ($n.Minigame.Count -gt 0) {
            if ($n.Minigame['成功']) { $t += $n.Minigame['成功'] }
            if ($n.Minigame['失敗']) { $t += $n.Minigame['失敗'] }
        }
        return ,$t
    }

    # リンク整合
    foreach ($n in $nodes.Values) {
        foreach ($tgt in (Get-OutTargets $n)) {
            if (-not $nodes.ContainsKey($tgt)) {
                $fail.Add(("存在しない遷移先「{0}」← ノード {1}" -f $tgt, $n.Id))
            }
        }
        if ($n.Tags.Count -gt 0) {
            # エンディングは終端であること
            if ((Get-OutTargets $n).Count -gt 0) {
                $fail.Add(("エンディングに遷移が存在「{0}」" -f $n.Id))
            }
            # 必須フィールド
            foreach ($req in @('種別', '称号', '危険度', 'シェア文')) {
                if (-not $n.EndingFields.ContainsKey($req) -or [string]::IsNullOrWhiteSpace($n.EndingFields[$req])) {
                    $fail.Add(("エンディング「{0}」に必須項目「{1}」がない" -f $n.Id, $req))
                }
            }
            if ($n.EndingFields.ContainsKey('種別')) {
                $decl = $n.EndingFields['種別'].ToUpper()
                if (@('BAD', 'CLEAR', 'TRUE') -notcontains $decl) {
                    $fail.Add(("エンディング「{0}」の種別が不正: {1}" -f $n.Id, $decl))
                } elseif ($n.Tags -notcontains $decl) {
                    $fail.Add(("エンディング「{0}」の見出しタグと種別不一致: タグ[{1}] vs 種別[{2}]" -f $n.Id, ($n.Tags -join ','), $decl))
                }
            }
            if ($n.EndingFields.ContainsKey('シェア文') -and $n.EndingFields['シェア文'].Length -lt 10) {
                $warn.Add(("エンディング「{0}」のシェア文が短すぎます" -f $n.Id))
            }
        } else {
            if ((Get-OutTargets $n).Count -eq 0) {
                $fail.Add(("非終端ノードに選択肢も遷移もない「{0}」" -f $n.Id))
            }
        }
    }

    # ミニゲーム整合
    $mgNodes = @($nodes.Values | Where-Object { $_.Minigame.Count -gt 0 })
    $allowedTypes = @('連打', 'タイミング', '順番', '暗記')
    foreach ($m in $mgNodes) {
        foreach ($req in @('方式', '目標', '制限秒', '成功', '失敗')) {
            if (-not $m.Minigame.ContainsKey($req) -or [string]::IsNullOrWhiteSpace($m.Minigame[$req])) {
                $fail.Add(("ミニゲーム「{0}」に必須項目「{1}」がない" -f $m.Id, $req))
            }
        }
        if ($m.Minigame.ContainsKey('方式') -and $allowedTypes -notcontains $m.Minigame['方式']) {
            $fail.Add(("ミニゲーム「{0}」の方式「{1}」は未対応（連打/タイミング/順番/暗記 のみ）" -f $m.Id, $m.Minigame['方式']))
        }
        if ($m.Minigame.ContainsKey('目標') -and $m.Minigame['目標'] -notmatch '(\d+)') {
            $warn.Add(("ミニゲーム「{0}」の目標が数値ではありません: {1}" -f $m.Id, $m.Minigame['目標']))
        }
        if ($m.Minigame.ContainsKey('制限秒') -and $m.Minigame['制限秒'] -notmatch '(\d+)') {
            $warn.Add(("ミニゲーム「{0}」の制限秒が数値ではありません: {1}" -f $m.Id, $m.Minigame['制限秒']))
        }
    }
    if ($mgNodes.Count -gt 2) {
        $warn.Add(("ミニゲームが{0}個あります（推奨1〜2個。使いすぎると新鮮さを失います）" -f $mgNodes.Count))
    }

    # 到達性（BFS: 辺数）
    $reach = @{}
    if ($nodes.ContainsKey('start')) {
        $queue = New-Object System.Collections.Generic.Queue[string]
        $queue.Enqueue('start'); $reach['start'] = 0
        while ($queue.Count -gt 0) {
            $id = $queue.Dequeue()
            foreach ($tgt in (Get-OutTargets $nodes[$id])) {
                if ($nodes.ContainsKey($tgt) -and -not $reach.ContainsKey($tgt)) {
                    $reach[$tgt] = $reach[$id] + 1
                    $queue.Enqueue($tgt)
                }
            }
        }
    }
    $orphans = @($nodes.Keys | Where-Object { -not $reach.ContainsKey($_) })
    foreach ($o in $orphans) {
        if ($o -eq 'start') { continue }
        $warn.Add(("startから到達できないノード「{0}」" -f $o))
    }

    # 最短経路タップ数（Dijkstra: ノード重み=そのノードのメッセージ数。タップ≒メッセージ表示回数）
    $dist = @{}
    if ($nodes.ContainsKey('start')) {
        foreach ($k in $nodes.Keys) { $dist[$k] = [int]::MaxValue }
        $dist['start'] = $nodes['start'].Messages.Count
        $visited = @{}
        while ($true) {
            $u = $null; $du = [int]::MaxValue
            foreach ($k in $nodes.Keys) {
                if (-not $visited.ContainsKey($k) -and $dist[$k] -lt $du) { $u = $k; $du = $dist[$k] }
            }
            if ($null -eq $u) { break }
            $visited[$u] = $true
            foreach ($tgt in (Get-OutTargets $nodes[$u])) {
                if ($nodes.ContainsKey($tgt)) {
                    $nd = $dist[$u] + $nodes[$tgt].Messages.Count
                    if ($nd -lt $dist[$tgt]) { $dist[$tgt] = $nd }
                }
            }
        }
    }

    # 最初の選択肢までの距離（離脱防止チェック）
    $firstChoiceDist = $null
    if ($nodes.ContainsKey('start')) {
        $q = New-Object System.Collections.Generic.Queue[string]
        $seen = @{ 'start' = $true }; $q.Enqueue('start')
        while ($q.Count -gt 0) {
            $id = $q.Dequeue()
            if ($nodes[$id].Choices.Count -gt 0) { $firstChoiceDist = $reach[$id]; break }
            foreach ($tgt in (Get-OutTargets $nodes[$id])) {
                if ($nodes.ContainsKey($tgt) -and -not $seen.ContainsKey($tgt)) { $seen[$tgt] = $true; $q.Enqueue($tgt) }
            }
        }
        if ($null -ne $firstChoiceDist -and $firstChoiceDist -gt 4) {
            $warn.Add(("最初の選択肢が{0}ノード先にあります（冒頭で選ばせる構成を推奨）" -f $firstChoiceDist))
        }
    }

    # 即死BADの確認
    $instantDeaths = @()
    foreach ($n in $nodes.Values) {
        if ($n.Tags -contains 'BAD' -and $dist.ContainsKey($n.Id) -and $dist[$n.Id] -lt [int]::MaxValue) {
            $instantDeaths += [pscustomobject]@{ Id = $n.Id; Taps = $dist[$n.Id] }
        }
    }
    $shortestBad = ($instantDeaths | Measure-Object -Property Taps -Minimum).Minimum
    if ($null -eq $shortestBad -or $shortestBad -gt $MaxInstantDeathTaps) {
        $warn.Add(("即死BAD（{0}タップ以内で到達するBAD）が見つかりません → リトライループ設計を見直す" -f $MaxInstantDeathTaps))
    }

    # クリア最短ルート
    $clearDist = @($nodes.Values | Where-Object { $_.Tags -contains 'CLEAR' -or $_.Tags -contains 'TRUE' } |
        ForEach-Object { [pscustomobject]@{ Id = $_.Id; Taps = $dist[$_.Id] } } |
        Where-Object { $_.Taps -lt [int]::MaxValue } | Sort-Object Taps)
    if ($clearDist.Count -gt 0) {
        $cd = $clearDist[0].Taps
        if ($cd -lt $MinClearTaps -or $cd -gt $MaxClearTaps) {
            $warn.Add(("最短クリアルートが{0}タップ（推奨{1}〜{2}タップ）" -f $cd, $MinClearTaps, $MaxClearTaps))
        }
    }

    $routes = @{
        InstantDeaths = $instantDeaths
        ShortestClear = if ($clearDist.Count -gt 0) { $clearDist[0] } else { $null }
    }
    return @{ Routes = $routes }
}

function Export-ScenarioJsonText {
    <#
    .SYNOPSIS
      ノードモデルをReact用JSON文字列化して返す（ファイルには書き出さない）。
    #>
    param(
        [Parameter(Mandatory = $true)]$Model,
        [string]$Title = ''
    )
    $outNodes = [ordered]@{}
    foreach ($id in ($Model.Nodes.Keys | Sort-Object)) {
        $n = $Model.Nodes[$id]
        $msgs = @()
        foreach ($m in $n.Messages) { $msgs += ,@{ speaker = $m.Speaker; text = $m.Text } }
        $chs = @()
        foreach ($c in $n.Choices) { $chs += ,@{ label = $c.Label; target = $c.Target } }
        $ed = $null
        if ($n.Tags.Count -gt 0) {
            $share = ''
            $danger = ''
            if ($n.EndingFields.ContainsKey('シェア文')) { $share = $n.EndingFields['シェア文'] }
            if ($n.EndingFields.ContainsKey('危険度')) { $danger = $n.EndingFields['危険度'] }
            $rank = ''
            if ($n.EndingFields.ContainsKey('称号')) { $rank = $n.EndingFields['称号'] }
            $ed = @{
                type      = if ($n.Tags.Count -gt 0) { $n.Tags[0] } else { '' }
                rank      = $rank
                danger    = $danger
                shareText = $share
            }
        }
        $nextVal = $n.Next
        $dirs = @()
        foreach ($d in $n.Effects) { $dirs += ,@{ type = $d.Type; value = $d.Value } }
        $mgOut = $null
        if ($n.Minigame.Count -gt 0) {
            $goal = 0; $sec = 0
            if ($n.Minigame['目標'] -match '(\d+)') { $goal = [int]$Matches[1] }
            if ($n.Minigame['制限秒'] -match '(\d+)') { $sec = [int]$Matches[1] }
            $typeMap = @{ '連打' = 'mash'; 'タイミング' = 'timing'; '順番' = 'sequence'; '暗記' = 'memory' }
            $mgOut = @{
                type    = $typeMap[$n.Minigame['方式']]
                label   = $n.Minigame['方式']
                goal    = $goal
                seconds = $sec
                success = $n.Minigame['成功']
                fail    = $n.Minigame['失敗']
            }
        }
        $outNodes[$id] = [ordered]@{
            messages   = $msgs
            choices    = $chs
            next       = $nextVal
            ending     = $ed
            directions = $dirs
            minigame   = $mgOut
        }
    }
    $obj = [ordered]@{
        meta = [ordered]@{
            title       = $Title
            start       = 'start'
            generatedAt = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
        }
        nodes = $outNodes
    }
    return ConvertTo-Json -InputObject $obj -Depth 8
}

Export-ModuleMember -Function Get-ScenarioModel, Test-ScenarioGraph, Export-ScenarioJsonText
