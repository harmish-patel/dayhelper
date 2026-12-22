Pod::Spec.new do |s|
  s.name           = 'BackupExclusion'
  s.version        = '1.0.0'
  s.summary        = 'Sets and reads the iOS "exclude from backup" flag on a file or folder'
  s.description    = 'Local Expo module of DayHelper (#102). iOS only.'
  s.license        = 'UNLICENSED'
  s.author         = 'DayHelper'
  s.homepage       = 'https://example.invalid'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end
