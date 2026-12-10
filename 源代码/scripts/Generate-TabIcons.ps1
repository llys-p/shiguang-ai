Add-Type -AssemblyName System.Drawing
$directory = Join-Path (Split-Path -Parent $PSScriptRoot) 'frontend/src/static/tab-icons'
foreach ($name in @('today', 'ai')) {
    foreach ($state in @('normal', 'selected')) {
        $bitmap = [System.Drawing.Bitmap]::new(81, 81)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $color = if ($state -eq 'selected') { [System.Drawing.Color]::FromArgb(170,88,53) }
                 else { [System.Drawing.Color]::FromArgb(125,107,92) }
        $pen = [System.Drawing.Pen]::new($color, 5)
        $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
        $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
        if ($name -eq 'today') {
            $graphics.DrawEllipse($pen, 27, 27, 27, 27)
            foreach ($angle in @(0,45,90,135,180,225,270,315)) {
                $radians = $angle * [Math]::PI / 180
                $x1 = [single](40.5 + 23 * [Math]::Cos($radians))
                $y1 = [single](40.5 + 23 * [Math]::Sin($radians))
                $x2 = [single](40.5 + 31 * [Math]::Cos($radians))
                $y2 = [single](40.5 + 31 * [Math]::Sin($radians))
                $graphics.DrawLine($pen, $x1, $y1, $x2, $y2)
            }
        } else {
            $points = [System.Drawing.PointF[]]@(
                [System.Drawing.PointF]::new(40,10), [System.Drawing.PointF]::new(47,32),
                [System.Drawing.PointF]::new(69,40), [System.Drawing.PointF]::new(47,48),
                [System.Drawing.PointF]::new(40,70), [System.Drawing.PointF]::new(33,48),
                [System.Drawing.PointF]::new(11,40), [System.Drawing.PointF]::new(33,32)
            )
            $graphics.DrawPolygon($pen, $points)
        }
        $path = Join-Path $directory "$name-$state.png"
        $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
        $pen.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
    }
}
