const { withXcodeProject } = require('expo/config-plugins');

/**
 * Gives the share extension the team and the App Groups capability.
 * expo-sharing leaves them out, and Xcode then makes a signing profile without the shared group.
 */
module.exports = (config) =>
  withXcodeProject(config, (result) => {
    const team = result.ios.appleTeamId;
    const project = result.modResults;
    const [id] = Object.entries(project.pbxNativeTargetSection()).find(
      ([, target]) => String(target.name).replace(/"/g, '') === 'expo-sharing-extension',
    ) ?? [];
    if (!id) throw new Error('The Xcode project has no share extension. Put ./share-team.js before expo-sharing in app.json.');

    const attributes = project.getFirstProject().firstProject.attributes.TargetAttributes[id];
    attributes.DevelopmentTeam = team;
    attributes.SystemCapabilities = { 'com.apple.ApplicationGroups.iOS': { enabled: 1 } };

    const list = project.pbxNativeTargetSection()[id].buildConfigurationList;
    for (const { value } of project.pbxXCConfigurationList()[list].buildConfigurations) {
      project.pbxXCBuildConfigurationSection()[value].buildSettings.DEVELOPMENT_TEAM = team;
    }
    return result;
  });
