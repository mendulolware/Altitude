# Prints one word per line as an SVG outline: width|path   (size 100, baseline at y=0)
Add-Type -AssemblyName PresentationCore,WindowsBase
$c=[Globalization.CultureInfo]::InvariantCulture
foreach($p in @(@('Cold','Bold'),@('Smoke','Bold'),@('Games','SemiBold'))){
 $tf=New-Object Windows.Media.Typeface((New-Object Windows.Media.FontFamily('Bahnschrift')),[Windows.FontStyles]::Normal,[Windows.FontWeights]::($p[1]),[Windows.FontStretches]::Condensed)
 $gt=$null; if(-not $tf.TryGetGlyphTypeface([ref]$gt)){throw 'Bahnschrift not found'}
 $x=0;$g=New-Object Windows.Media.GeometryGroup;$g.FillRule='Nonzero'
 foreach($ch in $p[0].ToCharArray()){$i=$gt.CharacterToGlyphMap[[int]$ch];$o=$gt.GetGlyphOutline($i,100,100).Clone();$o.Transform=New-Object Windows.Media.TranslateTransform($x,0);$g.Children.Add($o);$x+=$gt.AdvanceWidths[$i]*100}
 $f=[Windows.Media.PathGeometry]::CreateFromGeometry($g)
 $x.ToString($c)+'|'+($f.ToString($c) -replace '^F\d\s*','')+'|'+$gt.FontUri
}
